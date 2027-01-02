use super::{decode_text, diff_file_contents, get_diff, AppResult, DiffFileContents, MAX_SIDE_BYTES};
use crate::{git::{fast, ops}, ipc::blocking, paths, proc::lifetime};
use serde::Serialize;
use std::{collections::VecDeque, io, path::{Path, PathBuf}, process::Stdio, time::{Duration, UNIX_EPOCH}};
use tokio::{io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader}, process::{Child, ChildStdin, ChildStdout, Command}, sync::Mutex};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Snapshot {
    pub(super) diff_text: String,
    pub(super) contents: Option<DiffFileContents>,
    pub(super) version: Option<String>,
}

fn stamp(path: &Path) -> Option<String> {
    let meta = match path.symlink_metadata() {
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Some("missing".into()),
        result => result.ok()?,
    };
    if !meta.is_file() { return None; }
    let time = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_nanos();
    Some(format!("{}:{time}", meta.len()))
}

// cat-file may retain the index and resolved refs. Never carry it across a version change.
async fn version(cwd: &Path, path: &str, staged: bool) -> Option<(String, String)> {
    let (root, name) = (cwd.to_owned(), path.to_owned());
    blocking(move || {
        let dirs = fast::resolve_refs_only(&root)?;
        let index = stamp(&dirs.git_dir.join("index"))?;
        let repo = format!("{}:{index}", dirs.oid("HEAD")?);
        let work = if staged { String::new() } else {
            let target = ops::resolve_real_within_repo(&paths::text(&root), &name).ok()?;
            stamp(Path::new(&target))?
        };
        let key = format!("{repo}:{work}");
        Some((repo, key))
    }).await
}

struct Batch {
    cwd: PathBuf,
    revision: String,
    child: Child,
    last_used: tokio::time::Instant,
    input: ChildStdin,
    output: BufReader<ChildStdout>,
    blobs: VecDeque<(String, String)>,
}

impl Drop for Batch {
    fn drop(&mut self) {
        if let Some(pid) = self.child.id() { lifetime::released(pid); }
    }
}

impl Batch {
    fn open(cwd: &Path, revision: &str) -> io::Result<Self> {
        let mut command = Command::new("git");
        command.args(["cat-file", "--batch-command", "-Z"]).current_dir(cwd)
            .env("GIT_OPTIONAL_LOCKS", "0").env("GIT_TERMINAL_PROMPT", "0")
            .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).kill_on_drop(true);
        lifetime::prepare(command.as_std_mut());
        let mut child = command.spawn()?;
        let pid = child.id().expect("new child");
        #[cfg(windows)]
        lifetime::adopt(pid, child.raw_handle());
        #[cfg(unix)]
        lifetime::adopt(pid);
        Ok(Self {
            cwd: cwd.to_owned(), revision: revision.to_owned(),
            input: child.stdin.take().expect("piped stdin"),
            output: BufReader::new(child.stdout.take().expect("piped stdout")),
            child, last_used: tokio::time::Instant::now(), blobs: VecDeque::new(),
        })
    }

    async fn header(&mut self, request: &str) -> io::Result<String> {
        self.input.write_all(request.as_bytes()).await?;
        let mut bytes = Vec::new();
        self.output.read_until(0, &mut bytes).await?;
        if bytes.pop() != Some(0) { return Err(io::ErrorKind::UnexpectedEof.into()); }
        String::from_utf8(bytes).map_err(|_| io::ErrorKind::InvalidData.into())
    }

    async fn blob(&mut self, spec: &str, result: &mut DiffFileContents) -> io::Result<Option<String>> {
        let header = self.header(&format!("info {spec}\0")).await?;
        if header.ends_with(" missing") { return Ok(None); }
        let mut fields = header.split_whitespace();
        let (Some(id), Some(kind), Some(size)) = (fields.next(), fields.next(), fields.next()) else {
            return Err(io::ErrorKind::InvalidData.into());
        };
        if kind != "blob" { return Ok(None); }
        let size = size.parse::<u64>().map_err(|_| io::ErrorKind::InvalidData)?;
        if size > MAX_SIDE_BYTES { result.too_large = true; return Ok(None); }
        if let Some((_, text)) = self.blobs.iter().find(|(key, _)| key == id) { return Ok(Some(text.clone())); }
        if self.header(&format!("contents {id}\0")).await? != header { return Err(io::ErrorKind::InvalidData.into()); }
        let mut bytes = vec![0; size as usize + 1];
        self.output.read_exact(&mut bytes).await?;
        if bytes.pop() != Some(0) { return Err(io::ErrorKind::InvalidData.into()); }
        let text = decode_text(bytes);
        result.binary |= text.is_none();
        if let Some(value) = &text {
            if value.len() <= 256 * 1024 {
                if self.blobs.len() >= 16 { self.blobs.pop_front(); }
                self.blobs.push_back((id.into(), value.clone()));
            }
        }
        Ok(text)
    }
}

// Keep at most one idle reader. A foreground request never queues behind a speculative read.
static IDLE: Mutex<Option<Batch>> = Mutex::const_new(None);

async fn objects(cwd: &Path, path: &str, staged: bool, revision: &str) -> io::Result<DiffFileContents> {
    let reader = IDLE.lock().await.take();
    let mut batch = match reader {
        Some(batch) if batch.cwd == cwd && batch.revision == revision => batch,
        _ => Batch::open(cwd, revision)?,
    };
    let mut result = DiffFileContents::default();
    let index = format!(":0:{path}");
    if staged {
        result.old_label = "HEAD".into();
        result.new_label = "Staged".into();
        result.old_content = batch.blob(&format!("HEAD:{path}"), &mut result).await?;
        result.new_content = batch.blob(&index, &mut result).await?;
    } else {
        result.old_label = "Index".into();
        result.new_label = "Working Tree".into();
        result.old_content = batch.blob(&index, &mut result).await?;
    }
    let now = tokio::time::Instant::now();
    batch.last_used = now;
    *IDLE.lock().await = Some(batch);
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(30)).await;
        let mut slot = IDLE.lock().await;
        if slot.as_ref().is_some_and(|b| b.last_used == now) { *slot = None; }
    });
    Ok(result)
}

async fn sides(cwd: &Path, path: &str, staged: bool, revision: Option<&str>) -> AppResult<DiffFileContents> {
    if let Some(rev) = revision {
        let read = tokio::time::timeout(Duration::from_secs(10), objects(cwd, path, staged, rev));
        let work = async {
            if staged { return Ok(None); }
            let (root, name) = (paths::text(cwd), path.to_owned());
            blocking(move || ops::preview_bytes(&root, &name, MAX_SIDE_BYTES)).await
        };
        let (objects, work) = tokio::join!(read, work);
        if let Ok(Ok(mut result)) = objects {
            if let Some(file) = work? {
                result.too_large |= file.bytes.is_none();
                result.new_content = file.bytes.and_then(|bytes| result.content(bytes));
            }
            if result.too_large || result.binary { result.old_content = None; result.new_content = None; }
            return Ok(result);
        }
    }
    // Older Git versions do not support NUL-delimited batch-command output.
    diff_file_contents(cwd, path, if staged { "staged" } else { "unstaged" }, None).await
}

pub(super) async fn load(cwd: &Path, path: &str, staged: bool, known: Option<String>) -> AppResult<Option<Snapshot>> {
    if path.contains('\0') { return Err("Invalid Git path".into()); }
    let before = version(cwd, path, staged).await;
    if before.as_ref().is_some_and(|(_, key)| Some(key) == known.as_ref()) { return Ok(None); }
    let (patch, contents) = tokio::join!(get_diff(path, cwd, staged), sides(cwd, path, staged, before.as_ref().map(|v| v.0.as_str())));
    let diff_text = patch?;
    let contents = contents.ok();
    let stable = before.is_some() && version(cwd, path, staged).await == before;
    if before.is_some() && !stable {
        return Ok(Some(Snapshot { diff_text: get_diff(path, cwd, staged).await?, contents: None, version: None }));
    }
    Ok(Some(Snapshot {
        diff_text,
        version: if contents.is_some() { before.map(|v| v.1) } else { None },
        contents,
    }))
}
