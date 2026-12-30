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

use crate::app_data::{read_json, update_json};
use crate::ctx::Ctx;
use crate::error::AppResult;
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

fn read_stored(user_data: &Path) -> Stored {
    let Some(value) = read_json(&stored_path(user_data)) else { return Stored::default() };
    let mut stored: Stored = serde_json::from_value(value).unwrap_or_default();
    for paths in stored.repos.values_mut() {
        *paths = sanitize_paths(std::mem::take(paths));
    }
    stored
}

fn get_sync(user_data: &Path, cwd: &str) -> Vec<String> {
    let key = canonical_repo(cwd);
    let stored = read_stored(user_data);
    stored
        .repos
        .iter()
        .find(|(stored, _)| paths::same_path(stored, &key))
        .map(|(_, paths)| paths.clone())
        .unwrap_or_default()
}

fn set_sync(user_data: &Path, cwd: &str, paths: Vec<String>) -> std::io::Result<Vec<String>> {
    let key = canonical_repo(cwd);
    let clean = sanitize_paths(paths);
    let saved = clean.clone();
    update_json(&stored_path(user_data), move |old| {
        let mut stored: Stored = old.and_then(|value| serde_json::from_value(value).ok()).unwrap_or_default();
        stored.version = 1;
        stored.repos.retain(|stored, _| !paths::same_path(stored, &key));
        if !clean.is_empty() {
            stored.repos.insert(key, clean);
        }
        stored
    })?;
    Ok(saved)
}

/// The locked paths persisted for this repository.
pub async fn locked_for(ctx: &Ctx, cwd: &Path) -> Vec<String> {
    let dir = ctx.user_data.clone();
    let cwd = paths::text(cwd);
    blocking(move || get_sync(&dir, &cwd)).await
}

pub async fn route(ctx: &Ctx, channel: &str, args: &Args<'_>) -> AppResult<Option<Value>> {
    let value = match channel {
        "git:lockedFiles" => {
            let cwd: String = args.get(0)?;
            let dir = ctx.user_data.clone();
            json(blocking(move || get_sync(&dir, &cwd)).await)?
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
    let locked = locked_for(ctx, cwd).await;
    if locked.is_empty() {
        return Ok(());
    }
    let locked: HashSet<&str> = locked.iter().map(String::as_str).collect();
    let mut hits: Vec<String> = Vec::new();
    for path in paths {
        if locked.contains(path.as_str()) && !hits.contains(path) {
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
    let locked = locked_for(ctx, cwd).await;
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
    let locked: HashSet<&str> = locked.iter().map(String::as_str).collect();
    let mut hits: Vec<String> = Vec::new();
    for path in paths {
        if locked.contains(path.as_str()) && !hits.contains(&path) {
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
        assert_eq!(locked_for(&ctx, &first.0).await, vec!["a.txt"]);
        assert!(locked_for(&ctx, &second.0).await.is_empty());
        set_sync(&data.0, &paths::text(&first.0), Vec::new()).unwrap();
        assert!(locked_for(&ctx, &first.0).await.is_empty());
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
}
