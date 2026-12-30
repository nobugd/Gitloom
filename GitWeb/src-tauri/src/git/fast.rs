//! 普通 files 仓库的只读快速路径。任何歧义都返回 None，交由原 Git 命令处理。
use std::{
    collections::{BTreeMap, HashMap, VecDeque},
    env, fs,
    hash::{DefaultHasher, Hash, Hasher},
    io::ErrorKind,
    mem::size_of_val,
    path::{Path, PathBuf},
    sync::{Arc, LazyLock, Mutex},
    time::SystemTime,
};
use serde::{de::DeserializeOwned, Serialize};
use super::{history::BranchInfo, queue_key, sync::{GitIdentities, GitIdentity}};
use crate::paths;

pub(super) fn is_full_sha(s: &str) -> bool {
    s.len() == 40 && s.bytes().all(|b| b.is_ascii_digit() || matches!(b, b'a'..=b'f'))
}

// 区分不存在和读取失败，符号链接由 Git 自己解释。
fn metadata(p: &Path) -> Option<Option<fs::Metadata>> {
    match fs::symlink_metadata(p) {
        Ok(m) if !m.is_symlink() => Some(Some(m)),
        Err(e) if e.kind() == ErrorKind::NotFound => Some(None),
        _ => None,
    }
}

fn optional(p: &Path) -> Option<String> {
    match metadata(p)? {
        None => Some(String::new()),
        Some(m) if m.is_file() => fs::read_to_string(p).ok(),
        _ => None,
    }
}

#[derive(Default)]
struct Config {
    user: GitIdentity,
    attributes_file: Option<Box<str>>,
    urls: Vec<(Box<str>, Box<str>)>,
    hash: u64,
    remote: bool,
    ignore_case: Option<bool>,
    reftable: bool,
    custom_sort: bool,
}

impl Config {
    // 只接受简单配置。包含、URL 重写、续行和复杂转义都交给 Git。
    fn parse(raw: &str) -> Option<Self> {
        let lower = raw.to_ascii_lowercase();
        if lower.contains("[include") || lower.contains("insteadof") || raw.contains('\0') { return None; }
        let mut cfg = Self::default();
        let mut section = String::new();
        let mut remote = None;
        for line in raw.lines().map(str::trim) {
            if line.is_empty() || line.starts_with(['#', ';']) { continue; }
            if let Some(header) = line.strip_prefix('[') {
                let mut parts = header.strip_suffix(']')?.splitn(2, char::is_whitespace);
                section = parts.next()?.to_ascii_lowercase();
                if section.starts_with("include") || section.contains('.') || section.is_empty() { return None; }
                remote = None;
                if let Some(sub) = parts.next() {
                    let name = sub.trim().strip_prefix('"')?.strip_suffix('"')?;
                    if name.contains(['"', '\\']) { return None; }
                    if section == "remote" {
                        if name.is_empty() { return None; }
                        remote = Some(name);
                    } else { section.push('.'); }
                } else if section == "remote" { return None; }
                continue;
            }
            let (key, value) = line.split_once('=')?;
            let key = key.trim().to_ascii_lowercase();
            if section.is_empty() || key.is_empty() || !key.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') { return None; }
            let mut value = value.trim();
            if value.ends_with('\\') { return None; }
            if matches!(section.as_str(), "user" | "core" | "remote" | "extensions") {
                if value.starts_with('"') {
                    value = value.strip_prefix('"')?.strip_suffix('"')?;
                } else if value.contains(['#', ';']) { return None; }
                if value.contains(['"', '\\']) { return None; }
            }
            let nonempty = || (!value.trim().is_empty()).then(|| value.trim().to_owned());
            match (section.as_str(), key.as_str()) {
                ("core", "attributesfile") => cfg.attributes_file = Some(nonempty()?.into()),
                ("core", "bare") if !value.eq_ignore_ascii_case("false") => return None,
                ("core", "worktree") => return None,
                ("core", "repositoryformatversion") if !matches!(value, "0" | "1") => return None,
                ("extensions", "refstorage") if value.eq_ignore_ascii_case("reftable") => cfg.reftable = true,
                ("extensions", "refstorage") if value.eq_ignore_ascii_case("files") => {},
                ("extensions", _) => return None,
                ("core", "ignorecase") => cfg.ignore_case = Some(value.parse().ok()?),
                ("branch", "sort") | ("core", "warnambiguousrefs") => cfg.custom_sort = true,
                ("remote", "url") => {
                    cfg.remote = true;
                    cfg.urls.push((remote?.into(), nonempty()?.into()));
                }
                ("remote", _) => cfg.remote = true,
                ("user", "name") => cfg.user.name = nonempty(),
                ("user", "email") => cfg.user.email = nonempty(),
                _ => {}
            }
        }
        cfg.hash = content_hash(raw);
        Some(cfg)
    }
}

fn system_config() -> Option<Arc<Config>> {
    #[cfg(windows)]
    {
        // Git for Windows 的系统配置相对于安装目录。
        static SYSTEM: LazyLock<Option<PathBuf>> = LazyLock::new(|| {
            let bin = env::split_paths(&env::var_os("PATH")?).find(|p| p.join("git.exe").is_file())?;
            Some(bin.parent()?.join("etc/gitconfig"))
        });
        Some(config(SYSTEM.as_ref()?)?.unwrap_or_default())
    }
    #[cfg(not(windows))]
    Some(config(Path::new("/etc/gitconfig"))?.unwrap_or_default())
}

pub(super) struct Dirs {
    pub root: PathBuf,
    pub git_dir: PathBuf,
    common: PathBuf,
    local: Arc<Config>,
    global: Option<Arc<Config>>,
    ignore_case: bool,
    custom_sort: bool,
    reftable: bool,
    stamp: u64,
}

// 仓库定位和操作标记只需要本地布局，跳过系统和用户配置。
pub(super) fn resolve_worktree_only(cwd: &Path) -> Option<Dirs> {
    #[cfg(test)]
    if tests::FORCE_GIT.get() { return None; }
    if ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE", "GIT_NAMESPACE",
        "GIT_CONFIG", "GIT_CONFIG_COUNT", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_GLOBAL",
        "GIT_CONFIG_SYSTEM", "GIT_CONFIG_NOSYSTEM", "GIT_CEILING_DIRECTORIES", "GIT_OBJECT_DIRECTORY",
        "GIT_SHALLOW_FILE", "GIT_REPLACE_REF_BASE"].iter().any(|key| env::var_os(key).is_some()) { return None; }
    if !cwd.is_absolute() || !cwd.is_dir() || cwd.to_str()?.contains('\n') { return None; }
    let real = cwd.canonicalize().ok()?;
    let real = real.to_str()?;
    // 保留规范路径检查以识别指向其他位置的链接和目录联接，仅忽略 Windows 路径拼写差异。
    #[cfg(windows)]
    let real = {
        let actual = real.strip_prefix(r"\\?\").unwrap_or(real);
        let input = cwd.to_str()?.trim_end_matches(['/', '\\']).replace('/', "\\");
        if !actual.trim_end_matches('\\').eq_ignore_ascii_case(&input) { return None; }
        actual
    };
    #[cfg(not(windows))]
    if Path::new(real) != cwd { return None; }
    let canonical = Path::new(real);
    for root in canonical.ancestors() {
        if root.file_name().is_some_and(|s| s.eq_ignore_ascii_case(".git")) { return None; }
        let dot = root.join(".git");
        let Some(meta) = metadata(&dot)? else {
            // 裸仓库内部不能继续向上命中外层工作区。
            if root.join("HEAD").exists() { return None; }
            continue;
        };
        let git_dir = if meta.is_dir() { dot } else if meta.is_file() {
            root.join(fs::read_to_string(dot).ok()?.trim_end_matches(['\r','\n']).strip_prefix("gitdir: ")?)
        } else { return None };
        if meta.is_file() && !metadata(&git_dir)??.is_dir() { return None; }
        let link = optional(&git_dir.join("commondir"))?;
        let common = if link.is_empty() { git_dir.clone() } else {
            PathBuf::from(paths::resolve(git_dir.to_str()?, link.trim_end_matches(['\r','\n'])))
        };
        if !metadata(&common.join("objects"))??.is_dir() || !metadata(&common.join("refs"))??.is_dir() { return None; }
        let head = optional(&git_dir.join("HEAD"))?;
        if !is_full_sha(head.trim_end()) && !head.strip_prefix("ref: ").is_some_and(|r| valid_ref(r.trim_end())) { return None; }
        let local = config(&common.join("config"))??;
        if local.hash == content_hash("") { return None; }
        let mut stamp = DefaultHasher::new();
        // 同一路径删除再建仓库时，旧提交缓存不应沿用。
        (&common, meta.created().ok(), local.hash).hash(&mut stamp);
        // 顶层保留调用方拼写，子目录按 Git 的 --show-toplevel 返回磁盘上的实际大小写。
        let root = if root == canonical { cwd } else { root };
        return Some(Dirs {
            root: root.into(), git_dir, common, global: None, stamp: stamp.finish(),
            ignore_case: local.ignore_case.unwrap_or(false), custom_sort: local.custom_sort,
            reftable: local.reftable, local,
        });
    }
    None
}

// 引用存储由仓库决定，身份配置的条件包含不影响 files 布局。
pub(super) fn resolve_refs_only(cwd: &Path) -> Option<Dirs> {
    let mut dirs = resolve_worktree_only(cwd)?;
    dirs.reftable |= metadata(&dirs.common.join("reftable"))?.is_some();
    Some(dirs)
}

// 松散引用、packed-refs 和关联工作树的规模没有上限。每次在阻塞线程重新解析目录，
// 让 rev-list 前后的快照也能感知配置变化，保留 None 触发的 Git 回退。
pub(super) async fn enumerate_refs<T: Send + 'static>(cwd: &Path, read: fn(&Dirs) -> Option<T>) -> Option<T> {
    let cwd = cwd.to_owned();
    crate::ipc::blocking(move || resolve_git_dirs(&cwd).as_ref().and_then(read)).await
}

pub(super) fn resolve_git_dirs(cwd: &Path) -> Option<Dirs> {
    let mut dirs = resolve_refs_only(cwd)?;
    let home = env::var_os("HOME").map(PathBuf::from).or_else(env::home_dir)?;
    let xdg = env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).unwrap_or_else(|| home.join(".config")).join("git/config");
    let global = match (config(&home.join(".gitconfig"))?, config(&xdg)?) {
        (Some(_), Some(_)) => return None,
        (a, b) => a.or(b).unwrap_or_default(),
    };
    let system = system_config()?;
    if system.remote || global.remote { return None; }
    dirs.custom_sort |= global.custom_sort || system.custom_sort;
    dirs.ignore_case = dirs.local.ignore_case.or(global.ignore_case).or(system.ignore_case).unwrap_or(false);
    let mut stamp = DefaultHasher::new();
    (dirs.stamp, global.hash, system.hash).hash(&mut stamp);
    dirs.stamp = stamp.finish();
    dirs.global = Some(global);
    Some(dirs)
}

impl Dirs {
    pub fn url(&self, name: &str) -> Option<String> {
        self.local.urls.iter().find(|(n, _)| &**n == name).map(|(_, url)| url.to_string())
    }
    pub fn ignore_case(&self) -> bool { self.ignore_case }
    pub fn identities(self) -> GitIdentities {
        let user = |cfg: &Config| GitIdentity { name: cfg.user.name.clone(), email: cfg.user.email.clone() };
        GitIdentities { local: user(&self.local), global: self.global.as_deref().map(user).unwrap_or_default() }
    }
}

// 拒绝修订表达式、路径穿越及非法引用，不能把调用方传入的字符串直接拼到磁盘路径。
fn valid_ref(name: &str) -> bool {
    name.starts_with("refs/") && !name.contains("..") && !name.contains("@{") &&
        !name.ends_with('.') && !name.bytes().any(|b| b <= 32 || b == 127 || b"~^:?*[\\".contains(&b)) &&
        name.split('/').all(|p| !p.is_empty() && !p.starts_with('.') && !p.ends_with(".lock"))
}

type Refs = BTreeMap<String, String>;

fn loose(dir: &Path, prefix: &str, refs: &mut Refs) -> Option<()> {
    if prefix.len() > 1024 { return None; }
    for entry in fs::read_dir(dir).ok()? {
        let entry = entry.ok()?;
        let name = format!("{prefix}/{}", entry.file_name().to_str()?);
        if !valid_ref(&name) { return None; }
        let kind = entry.file_type().ok()?;
        if kind.is_dir() {
            loose(&entry.path(), &name, refs)?;
        } else if kind.is_file() {
            let value = fs::read_to_string(entry.path()).ok()?;
            let value = value.trim_end();
            if !is_full_sha(value) && !value.strip_prefix("ref: ").is_some_and(valid_ref) { return None; }
            refs.insert(name, value.to_owned());
        } else { return None; }
    }
    Some(())
}

// 有序切片支持二分查找，并可精确计算缓存的数组和字符串大小。
type Pairs = [(Box<str>, Box<str>)];

fn packed_id<'a>(packed: &'a Pairs, name: &str) -> Option<&'a str> {
    let index = packed.binary_search_by(|(key, _)| (&**key).cmp(name)).ok()?;
    Some(&packed[index].1)
}

impl Dirs {
    fn packed(&self) -> Option<Arc<Pairs>> {
        if self.reftable { return None; }
        let data = cached_file(&self.common.join("packed-refs"), |raw| {
            let mut refs: Vec<(Box<str>, Box<str>)> = Vec::new();
            for line in raw.lines() {
                if line.starts_with('#') || line.strip_prefix('^').is_some_and(is_full_sha) { continue; }
                let (id, name) = line.split_once(' ')?;
                if !valid_ref(name) || !is_full_sha(id) { return None; }
                refs.push((name.into(), id.into()));
            }
            refs.sort_unstable();
            if refs.windows(2).any(|p| p[0].0 == p[1].0) { return None; }
            Some(FileData::Packed(refs.into()))
        })?;
        match data {
            Some(FileData::Packed(refs)) => Some(refs),
            None => Some(Arc::default()),
            _ => None,
        }
    }

    // HEAD 属于工作树，普通分支和标签属于共享目录。先读松散引用，缺失才查打包文件。
    fn resolve(&self, name: &str, packed: &Pairs) -> Option<(String, String)> {
        let mut name = name.to_owned();
        for _ in 0..8 {
            let path = if name == "HEAD" { self.git_dir.join("HEAD") }
            else if valid_ref(&name) && ["refs/heads/", "refs/remotes/", "refs/tags/"].iter().any(|p| name.starts_with(p)) {
                self.common.join(&name)
            } else { return None };
            if name != "HEAD" {
                for dir in path.parent()?.ancestors().take_while(|p| *p != self.common.join("refs")) {
                    metadata(dir)?;
                }
            }
            let value = match metadata(&path)? {
                Some(m) if m.is_file() => fs::read_to_string(path).ok()?,
                None => packed_id(packed, &name)?.to_owned(),
                _ => return None,
            };
            let value = value.trim_end();
            if is_full_sha(value) { return Some((name, value.to_owned())); }
            name = value.strip_prefix("ref: ")?.to_owned();
        }
        None
    }

    pub fn oid(&self, name: &str) -> Option<String> {
        self.resolve(name, self.packed()?.as_ref()).map(|(_, oid)| oid)
    }

    pub fn ids(&self, names: &[&str]) -> Option<HashMap<String, String>> {
        let packed = self.packed()?;
        names.iter().map(|&name| Some((name.to_owned(), self.resolve(name, &packed)?.1))).collect()
    }

    pub fn origin_head(&self) -> Option<String> {
        let packed = self.packed()?;
        let (target, _) = self.resolve("refs/remotes/origin/HEAD", &packed)?;
        let short = target.strip_prefix("refs/remotes/")?;
        // 同名标签或本地分支会改变 symbolic-ref --short 的缩写结果。
        if short == "origin/HEAD" || self.custom_sort { return None; }
        for prefix in ["refs", "refs/heads", "refs/tags"] {
            let name = format!("{prefix}/{short}");
            if packed_id(&packed, &name).is_some() || metadata(&self.common.join(name))?.is_some() { return None; }
        }
        Some(short.into())
    }

    // BTreeMap 按引用名的字节顺序排列，松散引用覆盖同名的旧 packed 记录。
    fn list(&self, prefixes: &[&str]) -> Option<Refs> {
        let mut refs: Refs = self.packed()?.iter()
            .filter(|(name, _)| prefixes.iter().any(|p| name.strip_prefix(p).is_some_and(|s| s.starts_with('/'))))
            .map(|(name, id)| (name.to_string(), id.to_string())).collect();
        for &prefix in prefixes {
            let dir = self.common.join(prefix);
            if metadata(&dir)?.is_some() { loose(&dir, prefix, &mut refs)?; }
        }
        Some(refs)
    }

    pub fn remote_branches(&self) -> Option<Vec<String>> {
        if self.custom_sort { return None; }
        Some(self.list(&["refs/remotes"])?.into_iter().filter_map(|(name, value)| {
            let short = name.strip_prefix("refs/remotes/")?;
            (is_full_sha(&value) && short.contains('/')).then(|| short.to_owned())
        }).collect())
    }

    pub fn branches(&self) -> Option<Vec<BranchInfo>> {
        if self.custom_sort { return None; }
        // detached 时 git branch 还会输出一行本地化的伪分支，交给原命令。
        let head = optional(&self.git_dir.join("HEAD"))?;
        let current = head.trim_end().strip_prefix("ref: refs/heads/")?;
        let mut trees = HashMap::new();
        let worktrees = self.common.join("worktrees");
        if metadata(&worktrees)?.is_some() {
            if self.common.file_name()? != ".git" { return None; }
            let mut add = |dir: &Path, root: &Path| {
                let head = optional(&dir.join("HEAD"))?;
                if !is_full_sha(head.trim_end()) {
                    let branch = head.trim_end().strip_prefix("ref: refs/heads/")?;
                    if trees.insert(branch.to_owned(), root.to_str()?.to_owned()).is_some() { return None; }
                }
                Some(())
            };
            add(&self.common, self.common.parent()?)?;
            for entry in fs::read_dir(worktrees).ok()? {
                let entry = entry.ok()?;
                if !entry.file_type().ok()?.is_dir() { return None; }
                let file = optional(&entry.path().join("gitdir"))?;
                let file = Path::new(file.trim_end());
                if !file.is_absolute() || file.file_name()? != ".git" { return None; }
                add(&entry.path(), file.parent()?)?;
            }
        }
        self.list(&["refs/heads"])?.into_iter().map(|(name, value)| {
            if !is_full_sha(&value) { return None; }
            let name = name.strip_prefix("refs/heads/")?.to_owned();
            let tree = trees.get(&name).map_or("", String::as_str);
            let is_current = name == current;
            Some(BranchInfo::new(name, is_current, tree))
        }).collect()
    }

    fn cacheable(&self) -> Option<()> {
        if ["shallow", "info/grafts", "refs/replace"].iter().any(|p| self.common.join(p).exists()) { return None; }
        let packed = self.packed()?;
        let i = packed.partition_point(|(name, _)| &**name < "refs/replace/");
        if packed.get(i).is_some_and(|(name, _)| name.starts_with("refs/replace/")) { return None; }
        Some(())
    }

    pub fn unpublished(&self) -> Option<Option<Key>> {
        if !self.local.remote { return Some(None); }
        self.cacheable()?;
        let head = self.oid("HEAD")?;
        let refs = self.list(&["refs/heads", "refs/remotes"])?;
        // 指向标签等集合外目标的符号引用不能只按其名称缓存。
        for value in refs.values().filter(|v| !is_full_sha(v)) {
            if !refs.contains_key(value.strip_prefix("ref: ")?) { return None; }
        }
        let mut hash = DefaultHasher::new();
        refs.hash(&mut hash);
        Some(Some(self.key(&head, &hash.finish().to_string())))
    }
}

// 所有类别共用一个 FIFO 预算。存放紧凑的字节切片，避免 Vec 容量及嵌套 String 漏算。
const LIMIT: usize = 4 * 1024 * 1024;
#[derive(Clone, Copy, PartialEq)]
pub(super) enum Kind { Details, Files, Text, Last, Unpublished }
use Kind::*;
#[derive(Clone, PartialEq)]
pub(super) struct Key {
    repo: Box<str>,
    pub revision: Box<str>,
    stamp: u64,
}

impl Dirs {
    fn key(&self, id: &str, suffix: &str) -> Key {
        Key { repo: queue_key(&self.root).into(), revision: format!("{id}{suffix}").into(), stamp: self.stamp }
    }

    pub fn last_key(&self) -> Option<Key> {
        self.cacheable()?;
        Some(self.key(&self.oid("HEAD")?, ""))
    }
}

pub(super) fn commit_key(cwd: &Path, id: &str, suffix: &str) -> Option<Key> {
    if !is_full_sha(id) { return None; }
    let dirs = resolve_git_dirs(cwd)?;
    dirs.cacheable()?;
    let mut key = dirs.key(id, suffix);
    if dirs.root != cwd { key.repo = queue_key(cwd).into(); }
    // 空后缀只用于提交元数据和文件列表，无需读取属性文件。
    if suffix.is_empty() { return Some(key); }
    let path = Path::new(suffix);
    if !path.components().all(|c| matches!(c, std::path::Component::Normal(_))) { return None; }
    let home = env::var_os("HOME").map(PathBuf::from).or_else(env::home_dir)?;
    let system = system_config()?;
    let global = match dirs.local.attributes_file.as_deref()
        .or(dirs.global.as_ref()?.attributes_file.as_deref()).or(system.attributes_file.as_deref()) {
        Some(file) if file.starts_with("~/") => home.join(&file[2..]),
        Some(file) if Path::new(file).is_absolute() => PathBuf::from(file),
        // 相对路径和特殊前缀交给 Git 解释，避免缓存错误的文件。
        Some(_) => return None,
        None => env::var_os("XDG_CONFIG_HOME").map(PathBuf::from)
            .unwrap_or_else(|| home.join(".config")).join("git/attributes"),
    };
    // 从工作树根到文件父目录逐级读取，无法确认相对路径时放弃缓存。
    let target = cwd.join(path);
    let relative = target.parent()?.strip_prefix(&dirs.root).ok()?;
    let mut dir = dirs.root.clone();
    let root_attrs = dir.join(".gitattributes");
    let ancestors = std::iter::once(root_attrs).chain(relative.components().map(|part| {
        dir.push(part);
        dir.join(".gitattributes")
    }));
    let mut stamp = DefaultHasher::new();
    key.stamp.hash(&mut stamp);
    for file in ancestors.chain([dirs.common.join("info/attributes"), global]) {
        match cached_file(&file, |text| Some(FileData::Attributes(content_hash(text))))? {
            Some(FileData::Attributes(hash)) => hash.hash(&mut stamp),
            None => 0u64.hash(&mut stamp),
            _ => return None,
        }
    }
    key.stamp = stamp.finish();
    Some(key)
}

struct Entry { kind: Kind, key: Key, data: Box<[u8]> }
impl Entry {
    fn bytes(&self) -> usize { self.key.repo.len() + self.key.revision.len() + self.data.len() }
}

fn content_hash(text: &str) -> u64 {
    let mut hash = DefaultHasher::new();
    text.hash(&mut hash);
    hash.finish()
}

#[derive(Clone)]
enum FileData {
    Config(Arc<Config>),
    Packed(Arc<Pairs>),
    Attributes(u64),
}

struct FileEntry {
    path: Box<Path>,
    stamp: (SystemTime, u64, Option<SystemTime>),
    data: FileData,
    bytes: usize,
}

impl FileData {
    // 队列单独计算容量。这里计算 Arc 的强弱计数、载荷和载荷所有的堆分配。
    fn bytes(&self) -> usize {
        let pairs = |rows: &Pairs| rows.iter().map(|(a, b)| a.len() + b.len()).sum::<usize>();
        let counts = 2 * size_of::<usize>();
        match self {
            Self::Config(c) => counts + size_of::<Config>() + c.urls.capacity() * size_of::<(Box<str>, Box<str>)>()
                + c.attributes_file.as_deref().map_or(0, str::len) + pairs(&c.urls) + c.user.name.as_ref().map_or(0, String::capacity)
                + c.user.email.as_ref().map_or(0, String::capacity),
            Self::Packed(refs) => counts + size_of_val(&**refs) + pairs(refs),
            Self::Attributes(_) => 0,
        }
    }
}

// 未命中时才读取文件。读前后校验时间和大小，避免将 Git 原子替换后的内容挂到旧时间戳上。
fn cached_file(path: &Path, parse: impl FnOnce(&str) -> Option<FileData>) -> Option<Option<FileData>> {
    let Some(meta) = metadata(path)? else { return Some(None) };
    let stamp_of = |m: &fs::Metadata| {
        if !m.is_file() { return None; }
        Some((m.modified().ok()?, m.len(), m.created().ok()))
    };
    let stamp = stamp_of(&meta)?;
    {
        let cache = CACHE.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(file) = cache.files.iter().find(|f| f.stamp == stamp && &*f.path == path) {
            return Some(Some(file.data.clone()));
        }
    }
    let data = parse(&fs::read_to_string(path).ok()?)?;
    if stamp_of(&metadata(path)??)? != stamp { return None; }
    let bytes = path.as_os_str().len() + data.bytes();
    CACHE.lock().unwrap_or_else(|e| e.into_inner()).put_file(FileEntry {
        path: path.into(), stamp, data: data.clone(), bytes,
    });
    Some(Some(data))
}

fn config(path: &Path) -> Option<Option<Arc<Config>>> {
    match cached_file(path, |raw| Some(FileData::Config(Arc::new(Config::parse(raw)?))))? {
        Some(FileData::Config(c)) => Some(Some(c)),
        None => Some(None),
        _ => None,
    }
}

#[derive(Default)]
struct Cache {
    entries: VecDeque<Entry>,
    files: VecDeque<FileEntry>,
}

impl Cache {
    fn bytes(&self) -> usize {
        self.entries.capacity() * size_of::<Entry>() + self.entries.iter().map(Entry::bytes).sum::<usize>()
            + self.files.capacity() * size_of::<FileEntry>() + self.files.iter().map(|f| f.bytes).sum::<usize>()
    }

    fn put(&mut self, entry: Entry) {
        let limit = match entry.kind { Text | Unpublished => 64, Last => 128, _ => 256 };
        if entry.bytes() > LIMIT || (entry.kind == Text && entry.data.len() > 512 * 1024) { return; }
        self.entries.retain(|e| e.kind != entry.kind || (e.key != entry.key &&
            (e.kind != Unpublished || e.key.repo != entry.key.repo)));
        if self.entries.iter().filter(|e| e.kind == entry.kind).count() >= limit {
            self.entries.remove(self.entries.iter().position(|e| e.kind == entry.kind).unwrap());
        }
        self.entries.reserve(1);
        if self.make_room(entry.bytes()) { self.entries.push_back(entry); }
    }

    fn put_file(&mut self, file: FileEntry) {
        if file.bytes > LIMIT { return; }
        self.files.retain(|f| f.path != file.path);
        if self.files.len() == 64 { self.files.pop_front(); }
        self.files.reserve(1);
        if self.make_room(file.bytes) { self.files.push_back(file); }
    }

    // 两类缓存共用同一把锁和 4 MiB 上限，优先淘汰可以重新生成的提交结果。
    fn make_room(&mut self, extra: usize) -> bool {
        let mut bytes = self.bytes() + extra;
        while bytes > LIMIT {
            if let Some(old) = self.entries.pop_front() { bytes -= old.bytes(); }
            else if let Some(old) = self.files.pop_front() { bytes -= old.bytes; }
            else { return false; }
        }
        true
    }
}

static CACHE: LazyLock<Mutex<Cache>> = LazyLock::new(Default::default);

#[cfg(test)]
pub(super) fn cache_memory_bytes() -> usize {
    CACHE.lock().unwrap_or_else(|e| e.into_inner()).bytes()
}

pub(super) fn get<T: DeserializeOwned>(kind: Kind, key: &Option<Key>) -> Option<T> {
    let key = key.as_ref()?;
    let cache = CACHE.lock().unwrap_or_else(|e| e.into_inner());
    let entry = cache.entries.iter().find(|e| e.kind == kind && e.key == *key)?;
    serde_json::from_slice(&entry.data).ok()
}

pub(super) fn put(kind: Kind, key: Option<Key>, value: &impl Serialize) {
    let Some(key) = key else { return };
    if let Ok(data) = serde_json::to_vec(value) {
        CACHE.lock().unwrap_or_else(|e| e.into_inner()).put(Entry { kind, key, data: data.into() });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::git::{history, ops, repo, sync};
    use crate::testing::{commit_file, git, repo as new_repo, TempDir};

    // 仅在当前测试线程关闭快速路径，复用生产命令、错误处理和解析逻辑作为对照。
    thread_local! { pub static FORCE_GIT: std::cell::Cell<bool> = const { std::cell::Cell::new(false) }; }
    // 每个用例使用独立子进程，Git 和快速路径共享同一个临时 HOME，不改并行测试的环境。
    fn isolated() -> bool {
        if env::var_os("GITLOOM_FAST_HOME").is_some() { return true; }
        let home = TempDir::new("fast-home");
        let thread = std::thread::current();
        let result = std::process::Command::new(env::current_exe().unwrap())
            .args(["--exact", thread.name().unwrap(), "--include-ignored"])
            .env("GITLOOM_FAST_HOME", &home.0).env("HOME", &home.0)
            .env("XDG_CONFIG_HOME", home.0.join(".config"))
            .env("GIT_TRACE", home.0.join("trace"))
            .output().unwrap();
        let output = String::from_utf8_lossy(&result.stdout);
        assert!(result.status.success() && output.contains("1 passed"), "{output}{}", String::from_utf8_lossy(&result.stderr));
        false
    }

    #[tokio::test]
    async fn identity_profiles_preserve_ref_and_index_fast_paths() {
        if !isolated() { return; }
        let home = PathBuf::from(env::var_os("GITLOOM_FAST_HOME").unwrap());
        let dir = new_repo("profiles");
        let cwd = &dir.0;
        git(cwd, &["config", "core.ignorecase", "true"]);
        commit_file(cwd, "tracked", "base", "base");
        git(cwd, &["update-ref", "refs/remotes/origin/main", "HEAD"]);
        fs::write(cwd.join("tracked"), "changed").unwrap();
        fs::write(home.join(".gitconfig"), "[user]\nname = Global\n[includeIf \"gitdir:unused/\"]\npath = profile\n").unwrap();
        assert!(resolve_git_dirs(cwd).is_none());
        assert!(resolve_worktree_only(cwd).is_some());
        assert!(resolve_refs_only(cwd).is_some());
        let trace = home.join("trace");
        fs::write(&trace, "").unwrap();
        let local = "refs/heads/main";
        assert!(crate::git::ref_exists(cwd, local).await.unwrap());
        sync::compare_with_default(cwd, Some("main"), local, "refs/remotes/origin/main").await.unwrap();
        assert_eq!(sync::get_git_identity(cwd).await.unwrap().global.name.as_deref(), Some("Global"));
        for _ in 0..2 { repo::get_status(cwd).await.unwrap(); }
        // 直接核对 Git 子进程，避免回退命令返回相同结果而掩盖性能回退。
        let commands = fs::read_to_string(trace).unwrap();
        assert!(!commands.contains("git rev-parse") && !commands.contains("git for-each-ref"), "{commands}");
        assert_eq!(commands.matches("git ls-files").count(), 1, "{commands}");
    }

    #[tokio::test]
    async fn nested_attributes_invalidate_file_diff() {
        if !isolated() { return; }
        let dir = new_repo("attributes");
        let cwd = &dir.0;
        let path = "sub/example.dat";
        commit_file(cwd, path, "hello\n", "base");
        let id = git(cwd, &["rev-parse", "HEAD"]);
        let key = commit_key(cwd, &id, path);
        let text = history::get_commit_diff(&id, path, cwd).await.unwrap();
        assert!(text.contains("+hello"));
        assert_eq!(get::<String>(Text, &key), Some(text.clone()));
        assert!(history::get_commit_patch(cwd, &id).await.unwrap().contains("+hello"));
        assert!(!history::get_commit_file_stats(cwd, &id).await.unwrap()[0].binary);
        let attrs = cwd.join("sub/.gitattributes");
        fs::write(&attrs, "*.dat -diff\n").unwrap();
        assert!(history::get_commit_diff(&id, path, cwd).await.unwrap().contains("Binary files"));
        assert!(history::get_commit_patch(cwd, &id).await.unwrap().contains("Binary files"));
        assert!(history::get_commit_file_stats(cwd, &id).await.unwrap()[0].binary);
        fs::write(&attrs, "*.dat diff\n").unwrap();
        assert_eq!(history::get_commit_diff(&id, path, cwd).await.unwrap(), text);
        fs::remove_file(attrs).unwrap();

        let global = PathBuf::from(env::var_os("XDG_CONFIG_HOME").unwrap()).join("git/attributes");
        fs::create_dir_all(global.parent().unwrap()).unwrap();
        fs::write(global, "*.dat -diff\n").unwrap();
        assert!(history::get_commit_diff(&id, path, cwd).await.unwrap().contains("Binary files"));
        git(cwd, &["config", "core.attributesFile", "~/custom"]);
        assert_eq!(history::get_commit_diff(&id, path, cwd).await.unwrap(), text);
        fs::write(PathBuf::from(env::var_os("HOME").unwrap()).join("custom"), "*.dat -diff\n").unwrap();
        assert!(history::get_commit_diff(&id, path, cwd).await.unwrap().contains("Binary files"));
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn windows_path_variants_hit_fast_path() {
        if !isolated() { return; }
        let dir = new_repo("路径");
        commit_file(&dir.0, "a", "hello", "base");
        let mut path = paths::text(&dir.0).replace('\\', "/");
        path[..1].make_ascii_lowercase();
        path.push('/');
        let cwd = Path::new(&path);
        let dirs = resolve_git_dirs(cwd).expect("盘符小写、正斜杠及末尾分隔符应走快速路径");
        assert_eq!(dirs.oid("HEAD").unwrap(), git(cwd, &["rev-parse", "HEAD"]));
        assert_eq!(repo::repository_root(cwd).await.unwrap(), Some(path.clone()));
        assert_eq!(repo::is_git_repository(cwd).await.unwrap(), git(cwd, &["rev-parse", "--is-inside-work-tree"]) == "true");
        let sub = cwd.join("子目录");
        fs::create_dir(&sub).unwrap();
        assert!(resolve_git_dirs(&sub).is_some());
        FORCE_GIT.set(true);
        let expected = repo::repository_root(&sub).await.unwrap();
        FORCE_GIT.set(false);
        assert_eq!(repo::repository_root(&sub).await.unwrap(), expected);
    }

    #[test]
    fn file_cache_reuses_and_invalidates() {
        if !isolated() { return; }
        let dir = new_repo("stat");
        let cwd = &dir.0;
        let config_path = cwd.join(".git/config");
        let first = config(&config_path).unwrap().unwrap();
        assert!(Arc::ptr_eq(&first, &config(&config_path).unwrap().unwrap()));
        git(cwd, &["config", "user.name", "新作者"]);
        assert_eq!(config(&config_path).unwrap().unwrap().user.name.as_deref(), Some("新作者"));

        let dirs = resolve_git_dirs(cwd).unwrap();
        let id = "a".repeat(40);
        let packed = cwd.join(".git/packed-refs");
        fs::write(&packed, format!("{id} refs/heads/main\n")).unwrap();
        let refs = dirs.packed().unwrap();
        assert!(Arc::ptr_eq(&refs, &dirs.packed().unwrap()));
        assert_eq!(dirs.oid("HEAD"), Some(id.clone()));
        let key = commit_key(cwd, &id, "a.png").unwrap();
        fs::write(cwd.join(".gitattributes"), "*.png binary\n").unwrap();
        let changed = commit_key(cwd, &id, "a.png").unwrap();
        assert!(key != changed);
        fs::write(cwd.join(".git/info/attributes"), "*.txt text\n").unwrap();
        assert!(commit_key(cwd, &id, "a.png").unwrap() != changed);
        fs::write(&packed, format!("{id} refs/replace/{id}\n")).unwrap();
        assert!(dirs.oid("HEAD").is_none());
        assert!(commit_key(cwd, &id, "a.png").is_none());
        fs::write(&config_path, "[includeIf \"gitdir:x\"]\npath = other\n").unwrap();
        assert!(resolve_worktree_only(cwd).is_none());
    }


    #[test]
    fn environment_overrides_bypass_discovery() {
        if !isolated() { return; }
        // 用子进程隔离变量，避免修改并行测试所用的 Git 环境。
        if let Some(cwd) = env::var_os("GITLOOM_TEST_OVERRIDE_DIR") {
            assert!(resolve_git_dirs(Path::new(&cwd)).is_none());
            return;
        }
        let dir = new_repo("env");
        assert!(resolve_git_dirs(&dir.0).is_some());
        for key in ["GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE"] {
            let result = std::process::Command::new(env::current_exe().unwrap())
                .args(["--exact", "git::fast::tests::environment_overrides_bypass_discovery"])
                .env("GITLOOM_TEST_OVERRIDE_DIR", &dir.0).env(key, "override").output().unwrap();
            assert!(result.status.success() && String::from_utf8_lossy(&result.stdout).contains("1 passed"), "{key}");
        }
    }

    #[test]
    fn relative_gitfile_and_custom_worktree() {
        if !isolated() { return; }
        let dir = new_repo("gitfile");
        let cwd = &dir.0;
        fs::rename(cwd.join(".git"), cwd.join("metadata")).unwrap();
        fs::write(cwd.join(".git"), "gitdir: metadata\n").unwrap();
        let d = resolve_git_dirs(cwd).unwrap();
        assert_eq!(paths::text(&d.git_dir), paths::normalize(&git(cwd, &["rev-parse", "--absolute-git-dir"])));
        git(cwd, &["config", "core.worktree", ".."]);
        assert!(resolve_git_dirs(cwd).is_none());
    }

    #[tokio::test]
    async fn refs_and_worktrees_match_git() {
        if !isolated() { return; }
        let dir = new_repo("快速路径");
        let cwd = &dir.0;
        let sub = dir.dir("子目录");
        assert_eq!(repo::repository_root(Path::new(&sub)).await.unwrap(), Some(paths::text(cwd)));
        assert_eq!(repo::repository_root(cwd).await.unwrap(), Some(paths::text(cwd)));
        assert!(repo::repository_root(&cwd.join("missing")).await.is_err());
        let dirs = resolve_git_dirs(cwd).unwrap();
        assert!(dirs.oid("HEAD").is_none());
        assert_eq!(sync::read_last_commit(cwd).await.unwrap(), None);
        assert_eq!(dirs.branches().unwrap(), history::git_branches(cwd).await.unwrap());
        commit_file(cwd, "文件", "one", "第一条");
        git(cwd, &["remote", "add", "origin", "https://example.org/project"]);
        git(cwd, &["update-ref", "refs/remotes/origin/main", "HEAD"]);
        git(cwd, &["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main"]);
        git(cwd, &["tag", "-a", "v1", "-m", "tag"]);
        git(cwd, &["pack-refs", "--all"]);
        for name in ["HEAD", "refs/heads/main", "refs/remotes/origin/HEAD", "refs/tags/v1"] {
            assert_eq!(dirs.oid(name).unwrap(), git(cwd, &["rev-parse", "--verify", name]));
        }
        assert_eq!(dirs.origin_head().unwrap(), git(cwd, &["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]));
        assert_eq!(dirs.remote_branches().unwrap(), ["origin/main"]);
        assert!(history::get_unpublished_hashes(cwd).await.unwrap().unwrap().is_empty());
        assert_eq!(sync::read_last_commit(cwd).await.unwrap().unwrap().subject, "第一条");
        commit_file(cwd, "文件", "two", "第二条");
        assert_eq!(sync::read_last_commit(cwd).await.unwrap().unwrap().subject, "第二条");
        assert_eq!(history::get_unpublished_hashes(cwd).await.unwrap().unwrap().len(), 1);
        let other = TempDir::new("worktree");
        let path = other.path("工作树");
        git(cwd, &["worktree", "add", "-b", "功能/一", &path]);
        for tree in [cwd.as_path(), Path::new(&path)] {
            let d = resolve_git_dirs(tree).unwrap();
            assert_eq!(d.oid("HEAD").unwrap(), git(tree, &["rev-parse", "HEAD"]));
            assert_eq!(d.branches(), Some(history::git_branches(tree).await.unwrap()));
        }
        drop(other);
        assert_eq!(dirs.branches().unwrap(), history::git_branches(cwd).await.unwrap());
        git(cwd, &["checkout", "--detach", "v1"]);
        assert_eq!(dirs.oid("HEAD").unwrap(), git(cwd, &["rev-parse", "HEAD"]));
        assert!(dirs.branches().is_none());
        assert_eq!(history::get_branches(cwd).await.unwrap(), history::git_branches(cwd).await.unwrap());
    }

    #[tokio::test]
    async fn config_and_storage_fallback() {
        if !isolated() { return; }
        for text in ["[includeIf \"gitdir:x\"]", "[INCLUDE]", "[url \"x\"]\nInsteadOf = y",
            "[url \"x\"]\npushInsteadOf = y", "[core]\nbare = true", "[Core]\nworktree = /tmp"] {
            assert!(Config::parse(text).is_none());
        }
        assert!(Config::parse("[extensions]\nrefStorage = REFTABLE").unwrap().reftable);
        let dir = new_repo("config");
        let cwd = &dir.0;
        git(cwd, &["remote", "add", "origin", "old:repo"]);
        let d = resolve_git_dirs(cwd).unwrap();
        assert_eq!(d.url("origin").unwrap(), git(cwd, &["remote", "get-url", "origin"]));
        FORCE_GIT.set(true);
        let expected = sync::get_git_identity(cwd).await.unwrap();
        FORCE_GIT.set(false);
        assert_eq!(d.identities(), expected);
        fs::create_dir(cwd.join(".git/reftable")).unwrap();
        assert!(resolve_git_dirs(cwd).unwrap().branches().is_none());
        fs::remove_dir(cwd.join(".git/reftable")).unwrap();
        git(cwd, &["config", "url.new:.insteadOf", "old:"]);
        assert!(resolve_git_dirs(cwd).is_none());
        assert_eq!(sync::get_remote_url_for_polling(cwd).await.unwrap().unwrap(), git(cwd, &["remote", "get-url", "origin"]));
    }

    #[tokio::test]
    async fn cold_and_repeated_stats_match_name_status() {
        if !isolated() { return; }
        let dir = new_repo("stats");
        let cwd = &dir.0;
        commit_file(cwd, "old", "hello\n", "base");
        git(cwd, &["mv", "old", "新文件"]);
        commit_file(cwd, "binary", "\0abc", "rename");
        let id = git(cwd, &["rev-parse", "HEAD"]);
        let files = history::get_commit_files("HEAD", cwd).await.unwrap();
        let stats = history::get_commit_file_stats(cwd, &id).await.unwrap();
        assert_eq!(stats.len(), 2);
        assert!(stats.iter().any(|s| s.binary && s.status == "A"));
        assert!(stats.iter().any(|s| s.status == "R100" && s.path == "新文件"));
        assert_eq!(history::get_commit_files(&id, cwd).await.unwrap(), files);
        assert_eq!(history::get_commit_file_stats(cwd, &id).await.unwrap(), stats);
        assert!(commit_key(cwd, "HEAD", "").is_none());
        assert!(commit_key(cwd, &"A".repeat(40), "").is_none());
        assert!(commit_key(cwd, &id[..39], "").is_none());
    }

    #[test]
    fn fifo_limits_and_combined_memory() {
        let mut cache = Cache::default();
        let entry = |kind, i: usize, n| Entry {
            kind, key: Key { repo: i.to_string().into(), revision: "a".into(), stamp: 0 },
            data: vec![0; n].into(),
        };
        for (kind, cap) in [(Files, 256), (Details, 256), (Text, 64), (Last, 128), (Unpublished, 64)] {
            for i in 0..=cap { cache.put(entry(kind, i, 1)); }
            assert_eq!(cache.entries.iter().filter(|e| e.kind == kind).count(), cap);
            assert!(!cache.entries.iter().any(|e| e.kind == kind && &*e.key.repo == "0"));
        }
        cache.put(entry(Text, 999, 512 * 1024 + 1));
        assert!(!cache.entries.iter().any(|e| &*e.key.repo == "999"));
        for i in 0..16 {
            cache.put(entry(Text, i, 512 * 1024));
            assert!(cache.bytes() <= LIMIT);
        }
        for i in 0..65 {
            let path = PathBuf::from(i.to_string());
            cache.put_file(FileEntry {
                bytes: path.as_os_str().len(), path: path.into(),
                stamp: (SystemTime::UNIX_EPOCH, 0, None), data: FileData::Attributes(i),
            });
        }
        assert_eq!(cache.files.len(), 64);
        assert!(cache.bytes() <= LIMIT);
        assert_eq!(cache.entries.len(), 7);
    }

    #[tokio::test]
    #[ignore]
    async fn bench_fast_vs_git_empirical() {
        if !isolated() { return; }
        let cwd = Path::new(r"D:\Code\github\OpenGitDesktop");
        let id = git(cwd, &["rev-parse", "HEAD"]);
        assert!(resolve_git_dirs(cwd).is_some());
        macro_rules! bench {
            ($label:literal, $call:expr) => {{
                let mut medians = [0.0; 2];
                let mut baseline = None;
                for (i, force) in [true, false].into_iter().enumerate() {
                    FORCE_GIT.set(force);
                    let mut times = [0.0_f64; 5];
                    for t in &mut times {
                        let start = std::time::Instant::now();
                        let value = $call.await.unwrap();
                        *t = start.elapsed().as_secs_f64() * 1000.0;
                        if let Some(expected) = &baseline { assert_eq!(expected, &value); } else { baseline = Some(value); }
                    }
                    times.sort_by(f64::total_cmp);
                    medians[i] = times[2];
                }
                let [before, after] = medians;
                println!("{} {:.3} ms -> {:.3} ms ({:.1}x)", $label, before, after, before / after);
            }};
        }
        bench!("repository_root", repo::repository_root(cwd));
        bench!("operation", ops::get_operation_in_progress(cwd));
        bench!("get_status", repo::get_status(cwd));
        bench!("ref_exists", crate::git::ref_exists(cwd, "refs/heads/main"));
        bench!("origin_head", sync::read_origin_head(cwd));
        let branch = git(cwd, &["branch", "--show-current"]);
        bench!("compare", sync::compare_with_default(cwd, Some(&branch), "refs/heads/main", "refs/remotes/origin/main"));
        bench!("remote_url", sync::get_remote_url_for_polling(cwd));
        bench!("identity", sync::get_git_identity(cwd));
        bench!("branches", history::get_branches(cwd));
        bench!("remote_branches", history::get_remote_branches(cwd));
        bench!("last_commit", sync::read_last_commit(cwd));
        bench!("unpublished", history::get_unpublished_hashes(cwd));
        bench!("details", history::get_commit_details(cwd, &id));
        bench!("files", history::get_commit_files(&id, cwd));
        bench!("stats", history::get_commit_file_stats(cwd, &id));
        bench!("patch", history::get_commit_patch(cwd, &id));
        bench!("diff", history::get_commit_diff(&id, "README.md", cwd));
        println!("cache_memory_bytes={}", cache_memory_bytes());
    }
}
