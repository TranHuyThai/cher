use serde::{Deserialize, Serialize};
use std::{collections::HashSet, fs, io::ErrorKind, path::Path};
use tempfile::NamedTempFile;

#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Booklet {
    schema_version: u32,
    revision: u32,
    saved_at: Option<u64>,
    id: String,
    pub(crate) title: String,
    questions: Vec<Question>,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Question {
    id: String,
    label: String,
    source_page: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    prompt_height: Option<u32>,
    prompt_markdown: String,
    answer_markdown: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    first_page_id: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    extra_pages: Vec<WorkingPage>,
}

#[derive(Serialize, Deserialize, Debug, PartialEq)]
#[serde(deny_unknown_fields)]
struct WorkingPage {
    id: String,
    markdown: String,
}

impl Booklet {
    pub fn blank(title: String) -> Self {
        Self {
            schema_version: 1,
            revision: 0,
            saved_at: None,
            id: uuid::Uuid::new_v4().to_string(),
            title,
            questions: vec![],
        }
    }
    fn validate(&self) -> Result<(), String> {
        if self.schema_version != 1 || self.id.trim().is_empty() {
            return Err("Unsupported booklet version or missing ID".into());
        }
        let mut ids = HashSet::new();
        for q in &self.questions {
            if q.id.trim().is_empty() || !ids.insert(&q.id) || q.source_page == Some(0) {
                return Err("Invalid question ID or page".into());
            }
            let first = q
                .first_page_id
                .clone()
                .unwrap_or_else(|| format!("{}-answer", q.id));
            let mut pages = HashSet::new();
            for id in std::iter::once(&first).chain(q.extra_pages.iter().map(|page| &page.id)) {
                if id.trim().is_empty() || !pages.insert(id) {
                    return Err("Invalid or duplicate working page ID".into());
                }
            }
        }
        Ok(())
    }
}

fn read(path: &Path) -> Result<Booklet, String> {
    if !fs::symlink_metadata(path)
        .map_err(|e| e.to_string())?
        .is_file()
    {
        return Err("Expected a regular booklet file".into());
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    let book: Booklet = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    book.validate()?;
    Ok(book)
}

// Keep the temporary file on the same filesystem so replacement is atomic.
fn stage(dir: &Path, book: &Booklet) -> std::io::Result<NamedTempFile> {
    let mut file = NamedTempFile::new_in(dir)?;
    serde_json::to_writer_pretty(&mut file, book)?;
    file.as_file().sync_all()?;
    Ok(file)
}

pub fn open(dir: &Path) -> Result<Booklet, String> {
    read(&dir.join("booklet.json"))
}
pub fn create(dir: &Path, book: &Booklet) -> Result<(), String> {
    book.validate()?;
    stage(dir, book)
        .map_err(|e| e.to_string())?
        .persist_noclobber(dir.join("booklet.json"))
        .map_err(|e| e.to_string())?;
    Ok(())
}
pub fn load(dir: &Path) -> Result<Booklet, String> {
    let path = dir.join("booklet.json");
    if !path.try_exists().map_err(|e| e.to_string())? {
        let sample: Booklet = serde_json::from_str(include_str!("../../src/sample.json"))
            .map_err(|e| e.to_string())?;
        sample.validate()?;
        let file = stage(dir, &sample).map_err(|e| e.to_string())?;
        if let Err(e) = file.persist_noclobber(&path) {
            if e.error.kind() != ErrorKind::AlreadyExists {
                return Err(e.to_string());
            }
        }
    }
    read(&path)
}

pub fn save(dir: &Path, mut book: Booklet) -> Result<u32, String> {
    book.validate()?;
    let path = dir.join("booklet.json");
    let current = read(&path)?;
    if current.id != book.id || current.revision != book.revision {
        return Err("Booklet changed elsewhere. Copy your edits before reopening.".into());
    }
    book.revision = book.revision.checked_add(1).ok_or("Revision limit")?;
    stage(dir, &book)
        .map_err(|e| e.to_string())?
        .persist(path)
        .map_err(|e| e.to_string())?;
    Ok(book.revision)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn seed_edit_reopen_and_reject_stale_save() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path();
        let mut book = load(path).unwrap();
        let stale = load(path).unwrap();
        assert_eq!(book.saved_at, None);
        book.saved_at = Some(1700000000000);
        book.questions[1].prompt_height = Some(0);
        assert_eq!(book.questions.len(), 3);
        book.questions[1].answer_markdown = "**Answer** $x$".into();
        let json = serde_json::to_string(&book).unwrap();
        assert_eq!(book, serde_json::from_str::<Booklet>(&json).unwrap());
        save(path, book).unwrap();
        assert!(save(path, stale).is_err());
        assert_eq!(load(path).unwrap().saved_at, Some(1700000000000));
        assert_eq!(load(path).unwrap().questions[1].prompt_height, Some(0));
        assert_eq!(
            load(path).unwrap().questions[1].answer_markdown,
            "**Answer** $x$"
        );
    }

    #[test]
    fn extra_pages_round_trip_and_preserve_legacy_answer() {
        let dir = tempfile::tempdir().unwrap();
        let mut book = load(dir.path()).unwrap();
        let q = &mut book.questions[0];
        assert!(q.extra_pages.is_empty());
        q.answer_markdown = "original".into();
        q.extra_pages.push(WorkingPage {
            id: "part-b".into(),
            markdown: "$x$".into(),
        });
        save(dir.path(), book).unwrap();
        let mut reopened = load(dir.path()).unwrap();
        assert_eq!(reopened.questions[0].answer_markdown, "original");
        assert_eq!(reopened.questions[0].extra_pages[0].markdown, "$x$");
        reopened.questions[0].first_page_id = Some("part-b".into());
        assert!(save(dir.path(), reopened).is_err());
    }

    #[test]
    fn preserve_invalid_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("booklet.json");
        fs::write(&path, "{").unwrap();
        assert!(load(dir.path()).is_err());
        assert_eq!(fs::read_to_string(path).unwrap(), "{");
    }
}
