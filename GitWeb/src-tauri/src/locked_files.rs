//! Per-repository locked files: local changes the user froze out of staging
//! and commits. Stored in `locked-files.json` in the user-data folder.
//!
//! The renderer shows the list, but the backend is the source of truth and
//! refuses every staged or auto-staged locked path at the operation boundary,
//! so the assistant cannot bypass it with another tool.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::app_data::{with_lock, write_json};
use crate::ctx::Ctx;
use crate::error::{AppError, AppResult};
use crate::git::{read_with, GitOptions};
use crate::ipc::{blocking, json, Args};
use crate::paths;
use crate::{bail, msg};

const FILE_NAME: &str = "locked-files.json";

#[derive(Default, Serialize, Deserialize)]
struct Stored {
    #[serde(default)]
    version: u8,
    #[serde(default)]
    repos: BTreeMap<String, Vec<String>>,
}

fn stored_path(user_data: &Path) -> PathBuf {
    user_data.join(FILE_NAME)
}

fn canonical_repo(cwd: &str) -> String {
    paths::resolve("", cwd)
}

fn sanitize_paths(paths: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    paths.into_iter().filter(|path| !path.is_empty() && seen.insert(path.clone())).collect()
}

fn normalize_git_path(path: &str) -> String {
    let mut normalized = path.replace('\\', "/");
    while let Some(rest) = normalized.strip_prefix("./") {
        normalized = rest.to_string();
    }
    if cfg!(windows) {
        normalized.to_lowercase()
    } else {
        normalized
    }
}

fn same_git_path(a: &str, b: &str) -> bool {
    normalize_git_path(a) == normalize_git_path(b)
}

fn read_stored_at(path: &Path) -> AppResult<Stored> {
    let bytes = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Stored::default()),
        Err(err) => return Err(err.into()),
    };
    let value: Value = serde_json::from_slice(&bytes)
        .map_err(|err| AppError::raw(format!("locked-files.json inválido: {err}")))?;
    let mut stored: Stored = serde_json::from_value(value)
        .map_err(|err| AppError::raw(format!("locked-files.json inválido: {err}")))?;
    if stored.version > 1 {
        return Err(AppError::raw(format!("locked-files.json com versão desconhecida: {}", stored.version)));
    }
    for paths in stored.repos.values_mut() {
        *paths = sanitize_paths(std::mem::take(paths));
    }
    Ok(stored)
}

fn read_stored(user_data: &Path) -> AppResult<Stored> {
    read_stored_at(&stored_path(user_data))
}

fn get_sync(user_data: &Path, cwd: &str) -> AppResult<Vec<String>> {
    let key = canonical_repo(cwd);
    let stored = read_stored(user_data)?;
    Ok(stored
        .repos
        .iter()
        .find(|(stored, _)| paths::same_path(stored, &key))
        .map(|(_, paths)| paths.clone())
        .unwrap_or_default())
}

fn set_sync(user_data: &Path, cwd: &str, paths: Vec<String>) -> AppResult<Vec<String>> {
    let key = canonical_repo(cwd);
    let clean = sanitize_paths(paths);
    let saved = clean.clone();
    let path = stored_path(user_data);
    with_lock(&path, || -> AppResult<()> {
        let mut stored = read_stored_at(&path)?;
        stored.version = 1;
        stored.repos.retain(|stored, _| !paths::same_path(stored, &key));
        if !clean.is_empty() {
            stored.repos.insert(key, clean);
        }
        write_json(&path, &stored)?;
        Ok(())
    })?;
    Ok(saved)
}

/// The locked paths persisted for this repository.
pub async fn locked_for(ctx: &Ctx, cwd: &Path) -> AppResult<Vec<String>> {
    let dir = ctx.user_data.clone();
    let cwd = paths::text(cwd);
    blocking(move || get_sync(&dir, &cwd)).await
}

pub async fn route(ctx: &Ctx, channel: &str, args: &Args<'_>) -> AppResult<Option<Value>> {
    let value = match channel {
        "git:lockedFiles" => {
            let cwd: String = args.get(0)?;
            let dir = ctx.user_data.clone();
            json(blocking(move || get_sync(&dir, &cwd)).await?)?
        }
        "git:setLockedFiles" => {
            let paths: Vec<String> = args.get(0)?;
            let cwd: String = args.get(1)?;
            let dir = ctx.user_data.clone();
            json(blocking(move || set_sync(&dir, &cwd, paths)).await?)?
        }
        _ => return Ok(None),
    };
    Ok(Some(value))
}

/// Refuses when any of `paths` is locked in this repository.
pub async fn assert_paths_unlocked(ctx: &Ctx, cwd: &Path, paths: &[String]) -> AppResult<()> {
    let locked = locked_for(ctx, cwd).await?;
    if locked.is_empty() {
        return Ok(());
    }
    let mut hits: Vec<String> = Vec::new();
    for path in paths {
        if locked.iter().any(|item| same_git_path(item, path)) && !hits.contains(path) {
            hits.push(path.clone());
        }
    }
    if hits.is_empty() {
        return Ok(());
    }
    bail!(msg!("git.lockedFilesBlocked", hits.join(", ")));
}

/// Refuses when the index about to be committed records a locked path. A
/// private commit index (`index_env`) is checked as is; renames list both
/// names so a locked old name cannot hide behind a new one.
pub async fn assert_no_locked_staged(
    ctx: &Ctx,
    cwd: &Path,
    index_env: Option<&HashMap<String, String>>,
) -> AppResult<()> {
    let locked = locked_for(ctx, cwd).await?;
    if locked.is_empty() {
        return Ok(());
    }
    let env = index_env.cloned().unwrap_or_default();
    let diff = read_with(
        &["diff", "--cached", "--name-only", "--no-renames", "-z"],
        cwd,
        GitOptions::env(env.clone()),
    )
    .await?;
    let paths: Vec<String> = if diff.ok() {
        diff.stdout.split('\0').filter(|path| !path.is_empty()).map(String::from).collect()
    } else {
        // Unborn branch: every index entry would be recorded by the commit.
        let listed = crate::git::check(read_with(&["ls-files", "-z"], cwd, GitOptions::env(env)).await?, &["ls-files"])?;
        listed.stdout.split('\0').filter(|path| !path.is_empty()).map(String::from).collect()
    };
    let mut hits: Vec<String> = Vec::new();
    for path in paths {
        if locked.iter().any(|item| same_git_path(item, &path)) && !hits.contains(&path) {
            hits.push(path);
        }
    }
    if hits.is_empty() {
        return Ok(());
    }
    bail!(msg!("git.lockedFilesBlocked", hits.join(", ")));
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::AppError;
    use crate::testing::{commit_file, git, repo, TempDir};

    #[tokio::test]
    async fn stores_locks_per_repository_and_ignores_other_repos() {
        let data = TempDir::new("locked-user");
        let (ctx, _) = Ctx::for_test(data.0.clone());
        let first = repo("locked-first");
        let second = repo("locked-second");
        set_sync(&data.0, &paths::text(&first.0), vec!["a.txt".into(), "a.txt".into(), "".into()]).unwrap();
        assert_eq!(locked_for(&ctx, &first.0).await.unwrap(), vec!["a.txt"]);
        assert!(locked_for(&ctx, &second.0).await.unwrap().is_empty());
        set_sync(&data.0, &paths::text(&first.0), Vec::new()).unwrap();
        assert!(locked_for(&ctx, &first.0).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn refuses_committing_a_staged_locked_file_and_leaves_head_unchanged() {
        let data = TempDir::new("locked-commit-user");
        let (ctx, _) = Ctx::for_test(data.0.clone());
        let repo = repo("locked-commit");
        commit_file(&repo.0, "a.txt", "one\n", "init");
        std::fs::write(repo.0.join("a.txt"), "two\n").unwrap();
        git(&repo.0, &["add", "a.txt"]);
        set_sync(&data.0, &paths::text(&repo.0), vec!["a.txt".into()]).unwrap();
        let target = crate::git::repo::read_commit_target(&repo.0, &[]).await.unwrap();
        let err = {
            let cwd = repo.0.clone();
            let guard = move |env: HashMap<String, String>| async move { assert_no_locked_staged(&ctx, &cwd, Some(&env)).await };
            crate::git::repo::commit("msg", "", &repo.0, Some(&target), guard).await.unwrap_err()
        };
        let expected: AppError = msg!("git.lockedFilesBlocked", "a.txt").into();
        assert_eq!(err, expected);
        assert_eq!(git(&repo.0, &["rev-list", "--count", "HEAD"]), "1");
    }

    #[tokio::test]
    async fn blocks_explicit_auto_stage_paths_and_allows_other_staged_files() {
        let data = TempDir::new("locked-auto-user");
        let (ctx, _) = Ctx::for_test(data.0.clone());
        let repo = repo("locked-auto");
        commit_file(&repo.0, "a.txt", "one\n", "init");
        commit_file(&repo.0, "b.txt", "one\n", "b");
        std::fs::write(repo.0.join("a.txt"), "two\n").unwrap();
        std::fs::write(repo.0.join("b.txt"), "two\n").unwrap();
        git(&repo.0, &["add", "b.txt"]);
        set_sync(&data.0, &paths::text(&repo.0), vec!["a.txt".into()]).unwrap();
        assert_no_locked_staged(&ctx, &repo.0, None).await.unwrap();
        let err = assert_paths_unlocked(&ctx, &repo.0, &["a.txt".into(), "b.txt".into()]).await.unwrap_err();
        let expected: AppError = msg!("git.lockedFilesBlocked", "a.txt").into();
        assert_eq!(err, expected);
    }

    #[tokio::test]
    async fn corrupt_lock_file_fails_closed_and_is_not_overwritten() {
        let data = TempDir::new("locked-corrupt-user");
        let (ctx, _) = Ctx::for_test(data.0.clone());
        let repo = repo("locked-corrupt");
        let file = data.0.join("locked-files.json");
        std::fs::write(&file, "{not json").unwrap();
        assert!(locked_for(&ctx, &repo.0).await.is_err());
        assert!(set_sync(&data.0, &paths::text(&repo.0), vec!["a.txt".into()]).is_err());
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "{not json");
    }

    #[tokio::test]
    async fn matches_paths_with_leading_dot_slash_and_windows_separators() {
        let data = TempDir::new("locked-path-user");
        let (ctx, _) = Ctx::for_test(data.0.clone());
        let repo = repo("locked-path");
        set_sync(&data.0, &paths::text(&repo.0), vec!["dir/a.txt".into()]).unwrap();
        let err = assert_paths_unlocked(&ctx, &repo.0, &["./dir\\a.txt".into()]).await.unwrap_err();
        let expected: AppError = msg!("git.lockedFilesBlocked", "./dir\\a.txt").into();
        assert_eq!(err, expected);
    }
}
