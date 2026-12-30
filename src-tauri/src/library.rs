use crate::booklet::{self, Booklet};
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};
use uuid::Uuid;

type Result<T> = std::result::Result<T, String>;
fn io<T>(value: io::Result<T>) -> Result<T> {
    value.map_err(|e| e.to_string())
}

#[derive(Serialize)]
pub struct Entry {
    path: String,
    name: String,
    folder: bool,
    modified: u64,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
pub enum Change {
    Create {
        parent: String,
        name: String,
        folder: bool,
    },
    Rename {
        path: String,
        name: String,
    },
    Move {
        path: String,
        parent: String,
    },
    Delete {
        path: String,
    },
}

fn valid(name: &str) -> Result<()> {
    let stem = name.split('.').next().unwrap().trim_end().to_uppercase();
    if name.is_empty()
        || name.len() > 160
        || name.starts_with('.')
        || name.ends_with('.')
        || name.trim() != name
        || name
            .chars()
            .any(|c| c.is_control() || r#"<>:"/\|?*"#.contains(c))
        || name.to_lowercase().ends_with(".cher")
        || matches!(
            stem.as_str(),
            "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
        )
        || (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.chars().count() == 4
            && stem.ends_with(|c: char| "0123456789¹²³".contains(c))
    {
        return Err("Choose a portable name without reserved characters or a .cher suffix".into());
    }
    Ok(())
}

fn exists(p: &Path) -> Result<bool> {
    match fs::symlink_metadata(p) {
        Ok(_) => Ok(true),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}
fn check_dir(path: &Path) -> Result<()> {
    let info = io(fs::symlink_metadata(path))?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if info.file_attributes() & 0x400 != 0 {
            return Err("Reparse points are unsupported".into());
        }
    }
    if !info.is_dir() {
        return Err("Expected a local directory without links".into());
    }
    Ok(())
}

// Serialize the complete resolve/check/write sequence across desktop instances.
pub struct Library {
    root: PathBuf,
    _lock: fs::File,
}
impl Library {
    pub fn new(data: &Path) -> Result<Self> {
        io(fs::create_dir_all(data))?;
        let lock_path = data.join("library.lock");
        if exists(&lock_path)? && !io(fs::symlink_metadata(&lock_path))?.is_file() {
            return Err("Invalid library lock".into());
        }
        let lock = io(fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(lock_path))?;
        io(lock.lock())?;
        let root = data.join("Library");
        if !exists(&root)? {
            // Publish the entire first library at once. Never reseed an empty library.
            let temp = io(tempfile::tempdir_in(data))?;
            let old = if exists(&data.join("booklet.json"))? {
                Some(booklet::open(data)?)
            } else {
                None
            };
            Self::package(temp.path(), old.as_ref())?;
            io(fs::rename(temp.path(), &root))?;
        }
        check_dir(&root)?;
        Ok(Self {
            root: io(root.canonicalize())?,
            _lock: lock,
        })
    }

    fn package(parent: &Path, book: Option<&Booklet>) -> Result<()> {
        let temp = io(tempfile::tempdir_in(parent))?;
        io(fs::create_dir(temp.path().join("assets")))?;
        if let Some(book) = book {
            booklet::create(temp.path(), book)?
        } else {
            booklet::load(temp.path())?;
        }
        io(fs::rename(
            temp.path(),
            parent.join(format!("{}.cher", Uuid::new_v4())),
        ))
    }

    // Only normal folder components and a final .cher package are addressable.
    fn resolve(&self, path: &str, folder: bool) -> Result<PathBuf> {
        let mut dir = self.root.clone();
        if folder && path.is_empty() {
            return Ok(dir);
        }
        let mut parts = path.split('/').peekable();
        while let Some(part) = parts.next() {
            if !folder && parts.peek().is_none() {
                valid(part.strip_suffix(".cher").ok_or("Expected a booklet")?)?;
            } else {
                valid(part)?;
            }
            dir.push(part);
            check_dir(&dir)?;
            dir = io(dir.canonicalize())?;
            if !dir.starts_with(&self.root) {
                return Err("Path outside library".into());
            }
        }
        Ok(dir)
    }

    pub fn load(&self, path: &str) -> Result<Booklet> {
        booklet::open(&self.resolve(path, false)?)
    }
    pub fn save(&self, path: &str, book: Booklet) -> Result<u32> {
        booklet::save(&self.resolve(path, false)?, book)
    }

    pub fn list(&self) -> Result<Vec<Entry>> {
        let mut entries = vec![];
        let mut pending = vec![String::new()];
        while let Some(parent) = pending.pop() {
            let dir = self.resolve(&parent, true)?;
            for item in io(fs::read_dir(dir))? {
                let item = io(item)?;
                let name = item
                    .file_name()
                    .into_string()
                    .map_err(|_| "Unsupported filename")?;
                if name.starts_with('.') || !io(item.file_type())?.is_dir() {
                    continue;
                }
                let path = if parent.is_empty() {
                    name.clone()
                } else {
                    format!("{parent}/{name}")
                };
                let folder = !name.ends_with(".cher");
                let dir = self.resolve(&path, folder)?;
                let (name, meta) = if folder {
                    pending.push(path.clone());
                    (name, dir)
                } else {
                    // A damaged package must not prevent access to the rest of the library.
                    match booklet::open(&dir) {
                        Ok(book) => (book.title, dir.join("booklet.json")),
                        Err(_) => (format!("Unreadable booklet ({name})"), dir),
                    }
                };
                let modified = io(io(fs::metadata(meta))?.modified())?
                    .duration_since(UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_millis() as u64;
                entries.push(Entry {
                    path,
                    name,
                    folder,
                    modified,
                });
            }
        }
        Ok(entries)
    }

    pub fn change(&self, change: Change) -> Result<()> {
        let entries = self.list()?;
        // Require exact folder names from the scan, including on case-insensitive filesystems.
        if let Change::Create { parent, .. } | Change::Move { parent, .. } = &change {
            if !parent.is_empty()
                && !entries
                    .iter()
                    .any(|entry| entry.folder && entry.path == *parent)
            {
                return Err("Destination folder no longer exists".into());
            }
        }
        let unique = |parent: &str, name: &str, except: &str| -> Result<()> {
            valid(name)?;
            if entries.iter().any(|e| {
                e.path != except
                    && parent_of(&e.path) == parent
                    && e.name.to_lowercase() == name.to_lowercase()
            }) {
                return Err("That name is already in use here".into());
            }
            Ok(())
        };
        if let Change::Create {
            parent,
            name,
            folder,
        } = change
        {
            let dest = self.resolve(&parent, true)?;
            unique(&parent, &name, "")?;
            return if folder {
                io(fs::create_dir(dest.join(name)))
            } else {
                Self::package(&dest, Some(&Booklet::blank(name)))
            };
        }
        let path = match &change {
            Change::Rename { path, .. } | Change::Move { path, .. } | Change::Delete { path } => {
                path
            }
            _ => unreachable!(),
        };
        let entry = entries
            .iter()
            .find(|e| &e.path == path)
            .ok_or("Item no longer exists")?;
        let source = self.resolve(path, entry.folder)?;
        let dest = match change {
            Change::Rename { name, .. } => {
                unique(parent_of(&entry.path), &name, &entry.path)?;
                if !entry.folder {
                    let mut book = booklet::open(&source)?;
                    book.title = name;
                    return booklet::save(&source, book).map(|_| ());
                }
                source.with_file_name(name)
            }
            Change::Move { parent, .. } => {
                let dir = self.resolve(&parent, true)?;
                if dir.starts_with(&source) {
                    return Err("Cannot move a folder into itself".into());
                }
                unique(&parent, &entry.name, &entry.path)?;
                dir.join(source.file_name().ok_or("Missing filename")?)
            }
            Change::Delete { .. } => {
                // Move whole trees out of view, never recursively unlink user data.
                let trash = self.root.join(".trash");
                if !exists(&trash)? {
                    io(fs::create_dir(&trash))?;
                }
                check_dir(&trash)?;
                let batch = trash.join(Uuid::new_v4().to_string());
                io(fs::create_dir(&batch))?;
                batch.join(source.file_name().ok_or("Missing filename")?)
            }
            _ => unreachable!(),
        };
        if exists(&dest)? {
            return Err("Destination already exists".into());
        }
        io(fs::rename(source, dest))
    }
}
fn parent_of(path: &str) -> &str {
    path.rsplit_once('/').map_or("", |p| p.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn create(l: &Library, parent: &str, name: &str, folder: bool) -> Result<()> {
        l.change(Change::Create {
            parent: parent.into(),
            name: name.into(),
            folder,
        })
    }
    fn path(l: &Library, name: &str) -> String {
        l.list()
            .unwrap()
            .into_iter()
            .find(|e| e.name == name)
            .unwrap()
            .path
    }
    #[test]
    fn migrates_once_and_does_not_resurrect_deleted_books() {
        let data = tempfile::tempdir().unwrap();
        let original = booklet::load(data.path()).unwrap();
        let library = Library::new(data.path()).unwrap();
        let old = path(&library, &original.title);
        assert_eq!(library.load(&old).unwrap(), original);
        library.change(Change::Delete { path: old }).unwrap();
        drop(library);
        assert!(Library::new(data.path())
            .unwrap()
            .list()
            .unwrap()
            .is_empty());
        assert_eq!(booklet::open(data.path()).unwrap(), original);
    }
    #[test]
    fn move_tree_preserves_assets_and_saves_after_restart() {
        let data = tempfile::tempdir().unwrap();
        let l = Library::new(data.path()).unwrap();
        create(&l, "", "Year", true).unwrap();
        create(&l, "", "Math", true).unwrap();
        create(&l, "Math", "Lesson", false).unwrap();
        let old = path(&l, "Lesson");
        fs::write(l.root.join(&old).join("assets/notes.txt"), "notes").unwrap();
        let stale = l.load(&old).unwrap();
        l.change(Change::Rename {
            path: old.clone(),
            name: "Tutorial".into(),
        })
        .unwrap();
        assert!(l.save(&old, stale).is_err());
        l.change(Change::Move {
            path: "Math".into(),
            parent: "Year".into(),
        })
        .unwrap();
        l.change(Change::Rename {
            path: "Year/Math".into(),
            name: "Course".into(),
        })
        .unwrap();
        assert!(l.load(&old).is_err());
        let new = path(&l, "Tutorial");
        assert!(new.starts_with("Year/Course/"));
        l.change(Change::Move {
            path: new,
            parent: "Year".into(),
        })
        .unwrap();
        let new = path(&l, "Tutorial");
        l.save(&new, l.load(&new).unwrap()).unwrap();
        drop(l);
        let l = Library::new(data.path()).unwrap();
        assert_eq!(l.load(&new).unwrap().title, "Tutorial");
        assert_eq!(
            fs::read_to_string(l.root.join(&new).join("assets/notes.txt")).unwrap(),
            "notes"
        );
        l.change(Change::Delete {
            path: "Year".into(),
        })
        .unwrap();
        assert!(l.load(&new).is_err());
    }
    #[test]
    fn rejects_traversal_collisions_packages_and_cycles() {
        let data = tempfile::tempdir().unwrap();
        let l = Library::new(data.path()).unwrap();
        for invalid in [
            "",
            "..",
            "../escape",
            "/tmp",
            "A/B",
            r"C:\temp",
            "CON.txt",
            "x.cher",
            ".trash",
            "end.",
        ] {
            assert!(create(&l, "", invalid, true).is_err(), "{invalid}");
        }
        create(&l, "", "Year", true).unwrap();
        assert!(create(&l, "", "year", false).is_err());
        create(&l, "Year", "Course", true).unwrap();
        assert!(create(&l, "Year/../", "Bad", true).is_err());
        assert!(l
            .change(Change::Move {
                path: "Year".into(),
                parent: "Year/Course".into()
            })
            .is_err());
        assert!(l.change(Change::Delete { path: "".into() }).is_err());
        let package = path(&l, "Computer science practice");
        assert!(create(&l, &package, "Bad", true).is_err());
        assert!(l.load(&format!("../Library/{package}")).is_err());
        assert!(l.load("Year").is_err());
    }
    #[test]
    fn damaged_package_is_isolated_and_cannot_be_overwritten() {
        let data = tempfile::tempdir().unwrap();
        let l = Library::new(data.path()).unwrap();
        create(&l, "", "Notes", false).unwrap();
        let p = path(&l, "Notes");
        let original = l.load(&p).unwrap();
        let file = l.root.join(&p).join("booklet.json");
        fs::write(&file, "{").unwrap();
        assert_eq!(l.list().unwrap().len(), 2);
        assert!(l.load(&p).is_err());
        assert!(l.save(&p, original).is_err());
        assert_eq!(fs::read_to_string(file).unwrap(), "{");
        assert!(l.load(&path(&l, "Computer science practice")).is_ok());
    }

    #[cfg(unix)]
    #[test]
    fn refuses_links_in_root_folders_and_document() {
        use std::os::unix::fs::symlink;
        let data = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let l = Library::new(data.path()).unwrap();
        let package = path(&l, "Computer science practice");
        symlink(outside.path(), l.root.join("link")).unwrap();
        assert!(create(&l, "link", "Bad", true).is_err());
        assert!(!outside.path().join("Bad").exists());
        let book = l.load(&package).unwrap();
        let doc = l.root.join(&package).join("booklet.json");
        let target = outside.path().join("copy.json");
        fs::rename(&doc, &target).unwrap();
        symlink(&target, &doc).unwrap();
        assert!(l.load(&package).is_err());
        assert!(l.save(&package, book).is_err());
        let other = tempfile::tempdir().unwrap();
        symlink(outside.path(), other.path().join("Library")).unwrap();
        assert!(Library::new(other.path()).is_err());
    }
}
