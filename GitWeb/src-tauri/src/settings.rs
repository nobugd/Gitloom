//! The app's settings (`settings.json`) and the AI's (`ai-settings.json`) in
//! the user-data folder.
//!
//! Both are read field by field over the stored JSON, never through a fixed
//! struct: a file written by an older or newer version keeps the fields this
//! one does not know, and a field this one added comes back with its default.

use std::path::Path;

use serde_json::{json, Map, Value};

use crate::app_data::{read_json, update_json};
use crate::ctx::Ctx;
use crate::error::AppResult;
use crate::identity::sanitize_profiles;
use crate::ipc::{blocking, json, Args};

const FILE_NAME: &str = "settings.json";
const AI_FILE_NAME: &str = "ai-settings.json";

pub const DARK_SURFACES: [&str; 4] = ["graphite", "obsidian", "slate", "sapphire"];
pub const CODE_MINIMAP_STYLES: [&str; 2] = ["wide", "edge"];

// 保留旧版造型的存储值。Bloub 直接使用官方标识，切换语言不影响已保存的选择。
pub const GITIN_LOOKS: [&str; 17] = [
    "glass", "pearl", "white", "circle", "triangle", "diamond", "squircle", "capsule", "hexagon",
    "pebble", "cloud", "droplet", "ghost", "spark", "pentagon", "octopus", "flower",
];
pub const GITIN_MATERIALS: [&str; 4] = ["flat", "plush", "sticker", "matrix"];
pub const GITIN_SHIFT_MODES: [&str; 3] = ["off", "schedule", "random"];
pub const MAX_GITIN_SHIFTS: usize = 8;
pub const MIN_GITIN_RANDOM_DAYS: i64 = 1;
pub const MAX_GITIN_RANDOM_DAYS: i64 = 365;
#[allow(dead_code)] // Exported to TypeScript via generated.rs.
pub const GITIN_RANDOM_HANDOVER_HOUR: i64 = 7;
pub const MAX_CLONE_BASE_FOLDERS: usize = 10;

pub fn default_gitin_shifts() -> Value {
    json!([
        { "id": "morning", "startTime": "07:00", "look": "pearl", "material": "flat" },
        { "id": "afternoon", "startTime": "14:00", "look": "cloud", "material": "flat" },
        { "id": "night", "startTime": "20:00", "look": "ghost", "material": "flat" }
    ])
}
pub const MAX_PROTECTED_BRANCHES: usize = 30;
pub const DEFAULT_COMMIT_MAX_LENGTH: i64 = 300;
pub const MIN_COMMIT_MAX_LENGTH: i64 = 50;
pub const MAX_COMMIT_MAX_LENGTH: i64 = 2000;

/// Every setting and its value on a fresh install. The UI reads the same
/// object (src/shared/generated/constants.ts).
pub fn default_app_settings() -> Value {
    json!({
        "lastRepositoryPath": null,
        "commitAndPush": false,
        "commitTemplate": "",
        "commitLanguage": "",
        "commitMaxLength": DEFAULT_COMMIT_MAX_LENGTH,
        "coAuthorProject": false,
        "sensitiveCheck": true,
        "sensitiveCheckMode": "block",
        "colorScheme": "system",
        "darkSurface": "graphite",
        "minimapStyle": "wide",
        "language": "system",
        "cloneBaseFolders": [],
        "lastCloneBaseFolder": null,
        "cloneOrganizeByOwner": false,
        "autoRefreshRepos": true,
        "identityProfiles": [],
        "aiProtectedBranches": [],
        "aiConfirmDanger": false,
        "gitinLook": "pearl",
        "gitinMaterial": "flat",
        "gitinColor": null,
        "gitinBodyColor": null,
        "gitinShiftMode": "off",
        "gitinShifts": default_gitin_shifts(),
        "gitinRandomIntervalDays": MIN_GITIN_RANDOM_DAYS,
        "gitinRandomLook": null,
        "gitinRandomLastDate": null,
        "welcomePending": false
    })
}

fn object(value: Value) -> Map<String, Value> {
    match value {
        Value::Object(map) => map,
        _ => Map::new(),
    }
}

fn language_preference(value: &Value) -> &'static str {
    let tag = value.as_str().unwrap_or_default().to_ascii_lowercase();
    let mut parts = tag.split(['-', '_']);
    match parts.next() {
        Some("system") if tag == "system" => "system",
        Some("pt") => "pt-BR",
        Some("es") => "es",
        Some("zh") if matches!(parts.next(), None | Some("cn" | "hans" | "sg")) => "zh-CN",
        _ => "en",
    }
}

/// A colour as `#rrggbb` (lower case), or null when it is not one.
pub fn sanitize_hex_color(value: &Value) -> Value {
    match value.as_str() {
        Some(text) if text.len() == 7 && text.starts_with('#') && text[1..].chars().all(|c| c.is_ascii_hexdigit()) => {
            Value::String(text.to_lowercase())
        }
        _ => Value::Null,
    }
}

/// Trimmed, deduplicated (case-sensitive, as Git is), and without names Git
/// would reject outright. `*` only as a trailing prefix wildcard.
pub fn sanitize_branch_list(value: &Value) -> Vec<String> {
    let mut result: Vec<String> = Vec::new();
    for item in value.as_array().into_iter().flatten() {
        let Some(name) = item.as_str().map(str::trim) else { continue };
        let invalid_char = name.chars().any(|c| c.is_whitespace() || "~^:?[\\".contains(c));
        let inner_star = name.chars().rev().skip(1).any(|c| c == '*');
        if name.is_empty() || name.starts_with('-') || invalid_char || inner_star || result.iter().any(|n| n == name) {
            continue;
        }
        result.push(name.to_string());
    }
    result.truncate(MAX_PROTECTED_BRANCHES);
    result
}

fn sanitize_clone_base_folders(value: &Value) -> Vec<String> {
    let mut seen: Vec<String> = Vec::new();
    let mut result = Vec::new();
    for item in value.as_array().into_iter().flatten() {
        let Some(text) = item.as_str().map(str::trim).filter(|t| !t.is_empty()) else { continue };
        let key = text.trim_end_matches(['/', '\\']).to_lowercase();
        if seen.contains(&key) {
            continue;
        }
        seen.push(key);
        result.push(text.to_string());
    }
    result.truncate(MAX_CLONE_BASE_FOLDERS);
    result
}

/// Merged field by field (not just a fallback for a missing file), so a
/// settings.json from before a field existed still gets that field's default.
pub fn normalize_settings(stored: Value) -> Map<String, Value> {
    let defaults = object(default_app_settings());
    let stored = object(stored);
    let pick_bool = |key: &str| stored.get(key).filter(|v| v.is_boolean()).cloned().unwrap_or_else(|| defaults[key].clone());
    let pick_one_of = |key: &str, allowed: &[&str]| {
        stored
            .get(key)
            .filter(|v| v.as_str().is_some_and(|s| allowed.contains(&s)))
            .cloned()
            .unwrap_or_else(|| defaults[key].clone())
    };

    let mut out = defaults.clone();
    for (key, value) in &stored {
        out.insert(key.clone(), value.clone());
    }
    out.insert("colorScheme".into(), pick_one_of("colorScheme", &["dark", "light", "system"]));
    out.insert("darkSurface".into(), pick_one_of("darkSurface", &DARK_SURFACES));
    out.insert("minimapStyle".into(), pick_one_of("minimapStyle", &CODE_MINIMAP_STYLES));
    let language = stored.get("language").map(language_preference).unwrap_or("system");
    out.insert("language".into(), json!(language));
    normalize_commit_preferences(&mut out);
    out.insert("coAuthorProject".into(), pick_bool("coAuthorProject"));
    out.insert("sensitiveCheck".into(), pick_bool("sensitiveCheck"));
    out.insert("sensitiveCheckMode".into(), pick_one_of("sensitiveCheckMode", &["warn", "block"]));
    out.insert("cloneBaseFolders".into(), json!(sanitize_clone_base_folders(stored.get("cloneBaseFolders").unwrap_or(&Value::Null))));
    let last_clone = stored.get("lastCloneBaseFolder").and_then(Value::as_str).map(str::trim).filter(|t| !t.is_empty());
    out.insert("lastCloneBaseFolder".into(), json!(last_clone));
    out.insert("cloneOrganizeByOwner".into(), pick_bool("cloneOrganizeByOwner"));
    out.insert("autoRefreshRepos".into(), pick_bool("autoRefreshRepos"));
    out.insert("identityProfiles".into(), json!(sanitize_profiles(stored.get("identityProfiles").unwrap_or(&Value::Null))));
    out.insert("aiProtectedBranches".into(), json!(sanitize_branch_list(stored.get("aiProtectedBranches").unwrap_or(&Value::Null))));
    out.insert("aiConfirmDanger".into(), pick_bool("aiConfirmDanger"));
    out.insert("gitinLook".into(), pick_one_of("gitinLook", &GITIN_LOOKS));
    out.insert("gitinMaterial".into(), pick_one_of("gitinMaterial", &GITIN_MATERIALS));
    out.insert("gitinColor".into(), sanitize_hex_color(stored.get("gitinColor").unwrap_or(&Value::Null)));
    out.insert("gitinBodyColor".into(), sanitize_hex_color(stored.get("gitinBodyColor").unwrap_or(&Value::Null)));
    normalize_gitin_shift_settings(&mut out);
    out.insert("welcomePending".into(), json!(stored.get("welcomePending") == Some(&Value::Bool(true))));
    out
}

fn is_valid_hhmm(text: &str) -> bool {
    let bytes = text.as_bytes();
    if bytes.len() != 5 || bytes[2] != b':' || !bytes[0..2].iter().chain(&bytes[3..5]).all(u8::is_ascii_digit) {
        return false;
    }
    let hour: u8 = text[0..2].parse().unwrap_or(99);
    let minute: u8 = text[3..5].parse().unwrap_or(99);
    hour < 24 && minute < 60
}

fn sanitize_date_key(value: Option<&Value>) -> Value {
    let Some(text) = value.and_then(Value::as_str).map(str::trim) else {
        return Value::Null;
    };
    let bytes = text.as_bytes();
    if bytes.len() != 10
        || bytes[4] != b'-'
        || bytes[7] != b'-'
        || !bytes[0..4].iter().chain(&bytes[5..7]).chain(&bytes[8..10]).all(u8::is_ascii_digit)
    {
        return Value::Null;
    }
    let year: u32 = text[0..4].parse().unwrap_or(0);
    let month: u32 = text[5..7].parse().unwrap_or(0);
    let day: u32 = text[8..10].parse().unwrap_or(0);
    let max_day = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 {
                29
            } else {
                28
            }
        }
        _ => 0,
    };
    if year >= 1970 && day >= 1 && day <= max_day {
        Value::String(text.to_string())
    } else {
        Value::Null
    }
}

fn sanitize_gitin_shifts(value: Option<&Value>) -> Value {
    let Some(items) = value.and_then(Value::as_array) else {
        return default_gitin_shifts();
    };
    let mut seen_times: Vec<String> = Vec::new();
    let mut seen_ids: Vec<String> = Vec::new();
    let mut slots: Vec<(String, Value)> = Vec::new();
    for item in items {
        let Some(map) = item.as_object() else { continue };
        let Some(start_time) = map.get("startTime").and_then(Value::as_str).map(str::trim).filter(|t| is_valid_hhmm(t)) else {
            continue;
        };
        let Some(look) = map.get("look").and_then(Value::as_str).filter(|l| GITIN_LOOKS.contains(l)) else {
            continue;
        };
        if seen_times.iter().any(|t| t == start_time) {
            continue;
        }
        let material = map
            .get("material")
            .and_then(Value::as_str)
            .filter(|m| GITIN_MATERIALS.contains(m))
            .unwrap_or("flat");
        let raw_id = map
            .get("id")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|id| !id.is_empty() && id.chars().count() <= 32 && !id.chars().any(char::is_control))
            .filter(|id| !seen_ids.iter().any(|seen| seen == id));
        let id = match raw_id {
            Some(valid) => valid.to_string(),
            None => {
                let mut n = slots.len() + 1;
                loop {
                    let candidate = format!("shift-{n}");
                    if !seen_ids.iter().any(|seen| seen == &candidate) {
                        break candidate;
                    }
                    n += 1;
                }
            }
        };
        seen_times.push(start_time.to_string());
        seen_ids.push(id.clone());
        slots.push((
            start_time.to_string(),
            json!({
                "id": id,
                "startTime": start_time,
                "look": look,
                "material": material
            }),
        ));
    }
    if slots.is_empty() {
        return default_gitin_shifts();
    }
    slots.sort_by(|a, b| a.0.cmp(&b.0));
    slots.truncate(MAX_GITIN_SHIFTS);
    Value::Array(slots.into_iter().map(|(_, slot)| slot).collect())
}

fn normalize_gitin_shift_settings(settings: &mut Map<String, Value>) {
    let mode = settings
        .get("gitinShiftMode")
        .and_then(Value::as_str)
        .filter(|m| GITIN_SHIFT_MODES.contains(m))
        .unwrap_or("off");
    settings.insert("gitinShiftMode".into(), json!(mode));
    let shifts = sanitize_gitin_shifts(settings.get("gitinShifts"));
    settings.insert("gitinShifts".into(), shifts);
    let interval = settings
        .get("gitinRandomIntervalDays")
        .and_then(Value::as_f64)
        .filter(|n| n.is_finite())
        .map_or(MIN_GITIN_RANDOM_DAYS, |n| (n.round() as i64).clamp(MIN_GITIN_RANDOM_DAYS, MAX_GITIN_RANDOM_DAYS));
    settings.insert("gitinRandomIntervalDays".into(), json!(interval));
    let random_look = settings
        .get("gitinRandomLook")
        .and_then(Value::as_str)
        .filter(|l| GITIN_LOOKS.contains(l))
        .map(|l| json!(l))
        .unwrap_or(Value::Null);
    settings.insert("gitinRandomLook".into(), random_look);
    let last_date = sanitize_date_key(settings.get("gitinRandomLastDate"));
    settings.insert("gitinRandomLastDate".into(), last_date);
}

fn normalize_commit_preferences(settings: &mut Map<String, Value>) {
    static LANGUAGE: std::sync::LazyLock<regex::Regex> = std::sync::LazyLock::new(|| {
        regex::Regex::new(r"^[\p{L}\p{M}][\p{L}\p{M}\p{N} .()\x{FF08}\x{FF09}_-]*$").unwrap()
    });
    if !settings["commitTemplate"].as_str().is_some_and(|s| s.chars().count() <= 4000 && !s.contains('\0')) {
        settings.insert("commitTemplate".into(), json!(""));
    }
    let language = settings["commitLanguage"]
        .as_str()
        .filter(|s| s.chars().count() <= 48 && !s.chars().any(|c| c.is_control() || matches!(c, '\u{2028}' | '\u{2029}')))
        .map(str::trim)
        .filter(|s| *s != "system" && LANGUAGE.is_match(s))
        .unwrap_or_default();
    settings.insert("commitLanguage".into(), json!(language));
    let max_length = settings
        .get("commitMaxLength")
        .and_then(Value::as_f64)
        .filter(|n| n.is_finite())
        .map_or(DEFAULT_COMMIT_MAX_LENGTH, |n| (n.round() as i64).clamp(MIN_COMMIT_MAX_LENGTH, MAX_COMMIT_MAX_LENGTH));
    settings.insert("commitMaxLength".into(), json!(max_length));
}

pub fn get_settings(dir: &Path) -> Map<String, Value> {
    normalize_settings(read_json(&dir.join(FILE_NAME)).unwrap_or_else(default_app_settings))
}

/// Read, merge and write under one lock, so opening a repository
/// (lastRepositoryPath) and a settings change can never clobber each other.
pub fn set_app_settings(dir: &Path, partial: Map<String, Value>) -> AppResult<Map<String, Value>> {
    Ok(update_json(&dir.join(FILE_NAME), |current| {
        let mut next = normalize_settings(current.unwrap_or_else(default_app_settings));
        for (key, value) in partial {
            let value = if key == "language" { json!(language_preference(&value)) } else { value };
            next.insert(key, value);
        }
        normalize_commit_preferences(&mut next);
        normalize_gitin_shift_settings(&mut next);
        next
    })?)
}

pub fn set_last_repository_path(dir: &Path, path: Option<String>) -> AppResult<()> {
    set_app_settings(dir, Map::from_iter([("lastRepositoryPath".to_string(), json!(path))]))?;
    Ok(())
}

/// Only someone with nothing set up yet gets the welcome screen: no settings,
/// no AI settings and no repositories. Runs before anything writes
/// settings.json, or every install would look like an old one.
pub fn mark_fresh_install(dir: &Path) -> AppResult<()> {
    if read_json(&dir.join(FILE_NAME)).is_some() || read_json(&dir.join(AI_FILE_NAME)).is_some() {
        return Ok(());
    }
    if !crate::recent_repos::list(dir).repos.is_empty() {
        return Ok(());
    }
    set_app_settings(dir, Map::from_iter([
        ("welcomePending".to_string(), json!(true)),
        ("language".to_string(), json!("zh-CN")),
    ]))?;
    Ok(())
}

/// Before the app-wide language existed only the AI had one ('pt-BR' | 'en',
/// in ai-settings.json): whoever had picked English keeps English instead of
/// moving to the OS language. Once settings.json has `language` this does
/// nothing.
pub fn migrate_legacy_ai_language(dir: &Path) -> AppResult<()> {
    let app = read_json(&dir.join(FILE_NAME)).unwrap_or_else(|| json!({}));
    if app.get("language").is_some() {
        return Ok(());
    }
    let ai = read_json(&dir.join(AI_FILE_NAME)).unwrap_or_else(|| json!({}));
    let language = if ai.get("language").and_then(Value::as_str) == Some("en") { "en" } else { "system" };
    set_app_settings(dir, Map::from_iter([("language".to_string(), json!(language))]))?;
    Ok(())
}

// --- AI settings ---------------------------------------------------------
// Provider and model preferences only: API keys are never written here, they
// live in the OS-protected secret store (see credentials.rs).

pub const HARNESS_IDS: [&str; 8] = [
    "claude-code",
    "codex",
    "opencode",
    "cursor",
    "copilot",
    "antigravity",
    "omp",
    "pi",
];
pub const DEFAULT_MAX_DIFF_CHARS: i64 = 6000;
/// Below this a diff is cut to nothing useful.
pub const MIN_MAX_DIFF_CHARS: i64 = 1000;
pub const DEFAULT_INVESTIGATION_CONCURRENCY: i64 = 1;
pub const DEFAULT_INVESTIGATION_CONTEXT_TOKENS: i64 = 32_768;
const REASONING_EFFORT_LEVELS: [&str; 5] = ["off", "low", "medium", "high", "xhigh"];

pub fn is_harness_provider(provider: &str) -> bool {
    HARNESS_IDS.contains(&provider)
}

pub fn system_sampling() -> Value {
    json!({
        "thinking": { "temperature": 0.6, "topP": 0.95, "topK": 20, "minP": 0, "presencePenalty": 0, "repetitionPenalty": 1 },
        "nonThinking": { "temperature": 1, "topP": 0.95, "topK": 20, "minP": 0, "presencePenalty": 1.5, "repetitionPenalty": 1 }
    })
}

pub fn ai_defaults() -> Value {
    json!({
        "activeProvider": "openai",
        "keyProvider": "openai",
        "samplingMode": "system",
        "userSampling": system_sampling(),
        "maxDiffChars": DEFAULT_MAX_DIFF_CHARS,
        "investigationConcurrency": DEFAULT_INVESTIGATION_CONCURRENCY,
        "investigationContextTokens": DEFAULT_INVESTIGATION_CONTEXT_TOKENS,
        "reasoningEffort": "off",
        "providers": {
            "openai": { "model": "gpt-4o-mini", "apiBaseUrl": "https://api.openai.com/v1" },
            "claude": { "model": "claude-sonnet-5", "apiBaseUrl": "https://api.anthropic.com/v1" },
            "openrouter": { "model": "", "apiBaseUrl": "https://openrouter.ai/api/v1" },
            "ollama": { "model": "llama3", "apiBaseUrl": "http://localhost:11434/v1" },
            // No model: LM Studio serves whichever one the user loads.
            "lmstudio": { "model": "", "apiBaseUrl": "http://localhost:1234/v1" },
            // Magpie: the local routing gateway (OpenAI-compatible, no key). Routes are model ids like group/cheap-free-split.
            "magpie": { "model": "", "apiBaseUrl": "http://127.0.0.1:3425/v1" },
            // The most common "local server" case; the user puts their own address.
            "local": { "model": "", "apiBaseUrl": "http://localhost:11434/v1" },
            // No model = the harness's own; no URL, it is a local program.
            "claude-code": { "model": "", "apiBaseUrl": "" },
            "codex": { "model": "", "apiBaseUrl": "" },
            "opencode": { "model": "", "apiBaseUrl": "" },
            "cursor": { "model": "", "apiBaseUrl": "" },
            "copilot": { "model": "", "apiBaseUrl": "" },
            "antigravity": { "model": "", "apiBaseUrl": "" },
            "omp": { "model": "", "apiBaseUrl": "" },
            "pi": { "model": "", "apiBaseUrl": "" }
        }
    })
}

fn finite(value: Option<&Value>) -> Option<f64> {
    value.and_then(Value::as_f64).filter(|n| n.is_finite())
}

pub fn normalize_max_diff_chars(value: Option<&Value>) -> i64 {
    finite(value).map_or(DEFAULT_MAX_DIFF_CHARS, |n| (n.round() as i64).max(MIN_MAX_DIFF_CHARS))
}

pub fn normalize_reasoning_effort(value: Option<&Value>) -> &'static str {
    match value.and_then(Value::as_str) {
        // 'max' was the old top level; OpenAI calls it 'xhigh'.
        Some("max") => "xhigh",
        Some(level) => REASONING_EFFORT_LEVELS.iter().find(|l| **l == level).copied().unwrap_or("off"),
        None => "off",
    }
}

pub fn normalize_sampling_mode(value: Option<&Value>) -> &'static str {
    match value.and_then(Value::as_str) {
        Some("user") => "user",
        Some("none") => "none",
        _ => "system",
    }
}

/// Each field kept when it is a finite number, else the system profile's.
pub fn normalize_sampling(value: Option<&Value>) -> Value {
    let system = system_sampling();
    let mut out = Map::new();
    for profile in ["thinking", "nonThinking"] {
        let source = value.and_then(|v| v.get(profile));
        let mut params = Map::new();
        for field in ["temperature", "topP", "topK", "minP", "presencePenalty", "repetitionPenalty"] {
            let picked = source.and_then(|s| s.get(field)).filter(|v| finite(Some(v)).is_some());
            params.insert(field.into(), picked.cloned().unwrap_or_else(|| system[profile][field].clone()));
        }
        out.insert(profile.into(), Value::Object(params));
    }
    Value::Object(out)
}

fn clamp_integer(value: Option<&Value>, min: i64, max: i64, fallback: i64) -> i64 {
    finite(value).map_or(fallback, |n| (n.round() as i64).clamp(min, max))
}

pub fn normalize_ai_settings(stored: Value) -> Map<String, Value> {
    let defaults = object(ai_defaults());
    let stored = object(stored);
    let default_providers = defaults["providers"].as_object().cloned().unwrap_or_default();

    // A provider block saved before a default existed still gets it: an empty
    // or missing model or URL falls back, field by field.
    let truthy = |v: Option<&Value>| match v {
        None | Some(Value::Null) | Some(Value::Bool(false)) => None,
        Some(Value::String(s)) if s.is_empty() => None,
        Some(Value::Number(n)) if n.as_f64() == Some(0.0) => None,
        Some(other) => Some(other.clone()),
    };
    let mut providers = Map::new();
    for (key, defaults) in &default_providers {
        let saved = stored.get("providers").and_then(|p| p.get(key));
        providers.insert(
            key.clone(),
            json!({
                "model": truthy(saved.and_then(|s| s.get("model"))).unwrap_or_else(|| defaults["model"].clone()),
                "apiBaseUrl": truthy(saved.and_then(|s| s.get("apiBaseUrl"))).unwrap_or_else(|| defaults["apiBaseUrl"].clone()),
            }),
        );
    }

    // An unknown name (hand-edited file, a provider since removed) would leave
    // the whole AI area without a provider.
    let known = |key: &str| stored.get(key).and_then(Value::as_str).filter(|name| default_providers.contains_key(*name));
    let active = known("activeProvider").unwrap_or("openai").to_string();
    // Files from before keyProvider: the active provider when it uses a key.
    let key_provider = match known("keyProvider") {
        Some(name) if !is_harness_provider(name) => name.to_string(),
        _ if is_harness_provider(&active) => "openai".to_string(),
        _ => active.clone(),
    };

    let mut out = defaults.clone();
    for (key, value) in &stored {
        out.insert(key.clone(), value.clone());
    }
    out.insert("samplingMode".into(), json!(normalize_sampling_mode(stored.get("samplingMode"))));
    out.insert("userSampling".into(), normalize_sampling(stored.get("userSampling")));
    out.insert("maxDiffChars".into(), json!(normalize_max_diff_chars(stored.get("maxDiffChars"))));
    out.insert(
        "investigationConcurrency".into(),
        json!(clamp_integer(stored.get("investigationConcurrency"), 0, 8, DEFAULT_INVESTIGATION_CONCURRENCY)),
    );
    out.insert(
        "investigationContextTokens".into(),
        json!(clamp_integer(stored.get("investigationContextTokens"), 32_768, 131_072, DEFAULT_INVESTIGATION_CONTEXT_TOKENS)),
    );
    out.insert("reasoningEffort".into(), json!(normalize_reasoning_effort(stored.get("reasoningEffort"))));
    out.insert("activeProvider".into(), json!(active));
    out.insert("keyProvider".into(), json!(key_provider));
    out.insert("providers".into(), Value::Object(providers));
    out
}

pub fn get_ai_settings(dir: &Path) -> Map<String, Value> {
    normalize_ai_settings(read_json(&dir.join(AI_FILE_NAME)).unwrap_or_else(ai_defaults))
}

pub fn set_ai_settings(dir: &Path, settings: Value) -> AppResult<()> {
    update_json(&dir.join(AI_FILE_NAME), |_| settings)?;
    Ok(())
}

pub async fn route(ctx: &Ctx, channel: &str, args: &Args<'_>) -> AppResult<Option<Value>> {
    let dir = ctx.user_data.clone();
    let value = match channel {
        "settings:get" => json(blocking(move || get_settings(&dir)).await)?,
        "settings:setLastRepositoryPath" => {
            let path: Option<String> = args.get(0)?;
            json(blocking(move || set_last_repository_path(&dir, path)).await?)?
        }
        "settings:setAppSettings" => {
            let partial: Map<String, Value> = args.get(0)?;
            json(blocking(move || set_app_settings(&dir, partial)).await?)?
        }
        "ai:getSettings" => json(blocking(move || get_ai_settings(&dir)).await)?,
        "ai:setSettings" => {
            let settings: Value = args.get(0)?;
            json(blocking(move || set_ai_settings(&dir, settings)).await?)?
        }
        _ => return Ok(None),
    };
    Ok(Some(value))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    #[test]
    fn a_missing_file_reads_as_the_defaults() {
        let dir = TempDir::new("settings-defaults");
        assert_eq!(Value::Object(get_settings(&dir.0)), default_app_settings());
    }

    #[test]
    fn dark_surface_round_trips_and_defaults_to_graphite() {
        let dir = TempDir::new("dark-surface");
        assert_eq!(default_app_settings()["darkSurface"], "graphite");
        assert_eq!(normalize_settings(json!({}))["darkSurface"], "graphite");
        for surface in ["obsidian", "slate", "sapphire", "graphite"] {
            set_app_settings(&dir.0, object(json!({"darkSurface": surface}))).unwrap();
            assert_eq!(get_settings(&dir.0)["darkSurface"], surface);
        }
        assert_eq!(normalize_settings(json!({"darkSurface": "invalid"}))["darkSurface"], "graphite");
    }

    #[test]
    fn gitin_preserves_legacy_looks_and_validates_bloub_preferences() {
        let dir = TempDir::new("gitin-looks");
        let legacy = normalize_settings(json!({"gitinLook": "glass"}));
        assert_eq!(legacy["gitinLook"], "glass");
        assert_eq!(legacy["gitinMaterial"], "flat");
        for look in GITIN_LOOKS {
            set_app_settings(&dir.0, object(json!({"gitinLook": look, "gitinMaterial": "plush"}))).unwrap();
            let saved = get_settings(&dir.0);
            assert_eq!(saved["gitinLook"], look);
            assert_eq!(saved["gitinMaterial"], "plush");
        }
        let invalid = normalize_settings(json!({"gitinLook": "other", "gitinMaterial": 1}));
        assert_eq!(invalid["gitinLook"], "pearl");
        assert_eq!(invalid["gitinMaterial"], "flat");
    }

    #[test]
    fn gitin_shifts_and_random_settings_normalize_and_round_trip() {
        let dir = TempDir::new("gitin-shifts");
        let cleaned = normalize_settings(json!({
            "gitinShiftMode": "schedule",
            "gitinShifts": [
                { "id": "late", "startTime": "20:30", "look": "ghost", "material": "matrix" },
                { "id": "bad-time", "startTime": "25:00", "look": "cloud", "material": "flat" },
                { "id": "dup-time", "startTime": "20:30", "look": "spark", "material": "plush" },
                { "id": "early", "startTime": "07:00", "look": "pearl", "material": "unknown" }
            ],
            "gitinRandomIntervalDays": 999,
            "gitinRandomLook": "octopus",
            "gitinRandomLastDate": "2026-12-30"
        }));
        assert_eq!(cleaned["gitinShiftMode"], "schedule");
        assert_eq!(
            cleaned["gitinShifts"],
            json!([
                { "id": "early", "startTime": "07:00", "look": "pearl", "material": "flat" },
                { "id": "late", "startTime": "20:30", "look": "ghost", "material": "matrix" }
            ])
        );
        assert_eq!(cleaned["gitinRandomIntervalDays"], json!(MAX_GITIN_RANDOM_DAYS));
        assert_eq!(cleaned["gitinRandomLook"], "octopus");
        assert_eq!(cleaned["gitinRandomLastDate"], "2026-12-30");

        let fallback = normalize_settings(json!({
            "gitinShiftMode": "bogus",
            "gitinShifts": [],
            "gitinRandomIntervalDays": 0,
            "gitinRandomLook": "nonexistent",
            "gitinRandomLastDate": "2026-02-30"
        }));
        assert_eq!(fallback["gitinShiftMode"], "off");
        assert_eq!(fallback["gitinShifts"], default_gitin_shifts());
        assert_eq!(fallback["gitinRandomIntervalDays"], json!(MIN_GITIN_RANDOM_DAYS));
        assert_eq!(fallback["gitinRandomLook"], Value::Null);
        assert_eq!(fallback["gitinRandomLastDate"], Value::Null);

        let saved = set_app_settings(
            &dir.0,
            object(json!({
                "gitinShiftMode": "random",
                "gitinRandomIntervalDays": 3.4,
                "gitinRandomLook": "flower",
                "gitinRandomLastDate": "2026-12-30"
            })),
        )
        .unwrap();
        assert_eq!(saved["gitinShiftMode"], "random");
        assert_eq!(saved["gitinRandomIntervalDays"], json!(3));
        assert_eq!(saved["gitinRandomLook"], "flower");
        assert_eq!(saved["gitinRandomLastDate"], "2026-12-30");
    }

    #[test]
    fn keeps_unknown_fields_and_fixes_bad_ones_in_order() {
        let dir = TempDir::new("settings-merge");
        std::fs::write(
            dir.0.join(FILE_NAME),
            r##"{"commitAndPush":true,"futureField":{"a":1},"colorScheme":"neon","gitinColor":"#ABCDEF","gitinBodyColor":"red",
                "aiProtectedBranches":[" main ","main","-x","a b","rel*/x","release/*"],
                "cloneBaseFolders":["C:\\a\\","c:\\A","  ","D:\\b"],"lastCloneBaseFolder":"  ","welcomePending":"yes",
                "identityProfiles":[{"id":"1","name":"Ana","email":"ana@x.com"},{"id":"1","name":"Dup","email":"d@x.com"},{"id":"2","name":"<>","email":"x@y"}]}"##,
        )
        .unwrap();
        let settings = get_settings(&dir.0);
        assert_eq!(settings["commitAndPush"], json!(true));
        assert_eq!(settings["futureField"], json!({ "a": 1 }));
        assert_eq!(settings["colorScheme"], json!("system"));
        assert_eq!(settings["gitinColor"], json!("#abcdef"));
        assert_eq!(settings["gitinBodyColor"], Value::Null);
        assert_eq!(settings["aiProtectedBranches"], json!(["main", "release/*"]));
        assert_eq!(settings["cloneBaseFolders"], json!(["C:\\a\\", "D:\\b"]));
        assert_eq!(settings["lastCloneBaseFolder"], Value::Null);
        assert_eq!(settings["welcomePending"], json!(false));
        assert_eq!(settings["autoRefreshRepos"], json!(true));
        assert_eq!(
            settings["identityProfiles"],
            json!([{ "id": "1", "account": null, "folder": null, "name": "Ana", "email": "ana@x.com" }])
        );
        // Defaults first, in their order, then what only the file has.
        let keys: Vec<&String> = settings.keys().collect();
        assert_eq!(keys.first().map(|k| k.as_str()), Some("lastRepositoryPath"));
        assert_eq!(keys.last().map(|k| k.as_str()), Some("futureField"));
    }

    #[test]
    fn malformed_settings_survive_repository_open() {
        let dir = TempDir::new("broken-settings");
        let path = dir.0.join(FILE_NAME);
        let original = br#"{"language":"zh-CN","#;
        std::fs::write(&path, original).unwrap();
        assert_eq!(get_settings(&dir.0), normalize_settings(default_app_settings()));
        assert!(set_last_repository_path(&dir.0, Some("repo".into())).is_err());
        assert_eq!(std::fs::read(path).unwrap(), original);
    }

    #[test]
    fn commit_preferences_round_trip_and_preserve_legacy_settings() {
        let dir = TempDir::new("commit-preferences");
        let path = dir.0.join(FILE_NAME);
        std::fs::write(&path, r#"{"language":"zh-CN","future":{"a":1}}"#).unwrap();
        let old = get_settings(&dir.0);
        assert_eq!(old["commitTemplate"], "");
        assert_eq!(old["commitLanguage"], "");
        assert_eq!(old["commitMaxLength"], json!(DEFAULT_COMMIT_MAX_LENGTH));
        let template = "{{summary}}\n\n  {{description}}\n";
        set_app_settings(&dir.0, object(json!({"commitTemplate":template, "commitMaxLength":500}))).unwrap();
        for language in ["zh-CN", "en", "pt-BR", "es", "ja", " \u{97E9}\u{8BED} ", ""] {
            set_app_settings(&dir.0, object(json!({"commitLanguage":language}))).unwrap();
            let saved = get_settings(&dir.0);
            assert_eq!(saved["commitTemplate"], template);
            assert_eq!(saved["commitLanguage"], language.trim());
            assert_eq!(saved["commitMaxLength"], json!(500));
            assert_eq!(saved["language"], "zh-CN");
            assert_eq!(saved["future"], json!({"a":1}));
        }
        for (input, expected) in [(5, MIN_COMMIT_MAX_LENGTH), (99999, MAX_COMMIT_MAX_LENGTH)] {
            let saved = set_app_settings(&dir.0, object(json!({"commitMaxLength": input}))).unwrap();
            assert_eq!(saved["commitMaxLength"], json!(expected));
        }
        let rounded = set_app_settings(&dir.0, object(json!({"commitMaxLength": 420.4}))).unwrap();
        assert_eq!(rounded["commitMaxLength"], json!(420));
        for bad in [json!("300"), json!(true), json!(null)] {
            let read = normalize_settings(json!({"commitMaxLength": bad}));
            assert_eq!(read["commitMaxLength"], json!(DEFAULT_COMMIT_MAX_LENGTH));
        }
    }

    #[test]
    fn commit_preferences_enforce_unicode_limits_on_read_and_write() {
        let dir = TempDir::new("commit-limits");
        let valid = json!({"commitTemplate":"\u{1f4dd}".repeat(4000), "commitLanguage":"\u{5B57}".repeat(48)});
        let saved = set_app_settings(&dir.0, object(valid.clone())).unwrap();
        for key in ["commitTemplate", "commitLanguage"] {
            assert_eq!(saved[key], valid[key]);
        }
        for bad in [json!("system"), json!("en!"), json!("1ab"), json!(false), json!("en\n"), json!("a\tb"), json!("\u{85}"), json!("a\u{2028}b"), json!("\u{5B57}".repeat(49))] {
            let invalid = json!({"commitLanguage":bad, "commitTemplate":"\u{5B57}".repeat(4001)});
            let read = normalize_settings(invalid.clone());
            set_app_settings(&dir.0, object(invalid)).unwrap();
            let disk = read_json(&dir.0.join(FILE_NAME)).unwrap();
            for key in ["commitTemplate", "commitLanguage"] {
                assert_eq!(read[key], "");
                assert_eq!(disk[key], "");
            }
        }
        assert_eq!(normalize_settings(json!({"commitTemplate":42}))["commitTemplate"], "");
    }

    #[test]
    fn updates_merge_and_persist() {
        let dir = TempDir::new("settings-update");
        set_last_repository_path(&dir.0, Some("C:\\repo".into())).unwrap();
        let next = set_app_settings(&dir.0, Map::from_iter([("commitAndPush".to_string(), json!(true))])).unwrap();
        assert_eq!(next["lastRepositoryPath"], json!("C:\\repo"));
        assert_eq!(get_settings(&dir.0)["commitAndPush"], json!(true));
    }

    #[test]
    fn welcome_only_for_a_fresh_install() {
        let dir = TempDir::new("settings-fresh");
        mark_fresh_install(&dir.0).unwrap();
        assert_eq!(get_settings(&dir.0)["welcomePending"], json!(true));
        migrate_legacy_ai_language(&dir.0).unwrap();
        assert_eq!(get_settings(&dir.0)["language"], json!("zh-CN"));
        for (input, expected) in [
            ("zh", "zh-CN"), ("zh_Hans", "zh-CN"), ("zh-CN", "zh-CN"), ("unknown", "en"),
            ("pt-BR", "pt-BR"), ("en", "en"), ("es", "es"), ("system", "system"),
        ] {
            let saved = set_app_settings(&dir.0, Map::from_iter([("language".into(), json!(input))])).unwrap();
            assert_eq!(saved["language"], json!(expected));
            mark_fresh_install(&dir.0).unwrap();
            assert_eq!(get_settings(&dir.0)["language"], json!(expected));
        }

        let old = TempDir::new("settings-old");
        std::fs::write(old.0.join(AI_FILE_NAME), "{}").unwrap();
        mark_fresh_install(&old.0).unwrap();
        assert!(read_json(&old.0.join(FILE_NAME)).is_none());
    }

    #[test]
    fn the_old_ai_language_carries_over_once() {
        let dir = TempDir::new("settings-lang");
        std::fs::write(dir.0.join(AI_FILE_NAME), r#"{"language":"en"}"#).unwrap();
        migrate_legacy_ai_language(&dir.0).unwrap();
        assert_eq!(get_settings(&dir.0)["language"], json!("en"));
        set_app_settings(&dir.0, Map::from_iter([("language".to_string(), json!("es"))])).unwrap();
        migrate_legacy_ai_language(&dir.0).unwrap();
        assert_eq!(get_settings(&dir.0)["language"], json!("es"));

        let fresh = TempDir::new("settings-lang-none");
        migrate_legacy_ai_language(&fresh.0).unwrap();
        assert_eq!(get_settings(&fresh.0)["language"], json!("system"));
    }

    #[test]
    fn ai_settings_fill_in_and_repair() {
        let dir = TempDir::new("ai-settings");
        assert_eq!(get_ai_settings(&dir.0)["providers"]["claude"]["model"], json!("claude-sonnet-5"));
        std::fs::write(
            dir.0.join(AI_FILE_NAME),
            r#"{"activeProvider":"codex","keyProvider":"codex","reasoningEffort":"max","maxDiffChars":10.4,
                "investigationConcurrency":99,"samplingMode":"x","userSampling":{"thinking":{"temperature":0.2,"topP":"a"}},
                "providers":{"ollama":{"model":"qwen","apiBaseUrl":""}},"language":"en"}"#,
        )
        .unwrap();
        let ai = get_ai_settings(&dir.0);
        assert_eq!(ai["activeProvider"], json!("codex"));
        assert_eq!(ai["keyProvider"], json!("openai"));
        assert_eq!(ai["reasoningEffort"], json!("xhigh"));
        assert_eq!(ai["maxDiffChars"], json!(1000));
        assert_eq!(ai["investigationConcurrency"], json!(8));
        assert_eq!(ai["investigationContextTokens"], json!(32_768));
        assert_eq!(ai["samplingMode"], json!("system"));
        assert_eq!(ai["userSampling"]["thinking"]["temperature"], json!(0.2));
        assert_eq!(ai["userSampling"]["thinking"]["topP"], json!(0.95));
        assert_eq!(ai["providers"]["ollama"], json!({ "model": "qwen", "apiBaseUrl": "http://localhost:11434/v1" }));
        assert_eq!(ai["language"], json!("en"));
    }

    fn ai_from(stored: Value) -> Map<String, Value> {
        normalize_ai_settings(stored)
    }

    #[test]
    fn unknown_providers_fall_back_and_the_key_provider_is_never_a_harness() {
        assert_eq!(ai_from(json!({ "activeProvider": "gemini" }))["activeProvider"], json!("openai"));
        assert_eq!(ai_from(json!({ "activeProvider": "toString" }))["activeProvider"], json!("openai"));
        assert_eq!(ai_from(json!({ "activeProvider": "local" }))["activeProvider"], json!("local"));
        assert_eq!(ai_from(json!({ "activeProvider": "opencode", "keyProvider": "claude" }))["keyProvider"], json!("claude"));
        assert_eq!(ai_from(json!({ "activeProvider": "claude" }))["keyProvider"], json!("claude"));
        assert_eq!(ai_from(json!({ "activeProvider": "codex" }))["keyProvider"], json!("openai"));
        assert_eq!(ai_from(json!({ "activeProvider": "codex", "keyProvider": "opencode" }))["keyProvider"], json!("openai"));
        assert_eq!(ai_from(json!({ "maxDiffChars": 0 }))["maxDiffChars"], json!(MIN_MAX_DIFF_CHARS));
    }
}
