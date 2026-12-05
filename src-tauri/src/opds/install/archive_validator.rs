use std::io::Read;
use std::path::Path;

use crate::opds::acquisition::{MEDIA_TYPE_EPUB, MEDIA_TYPE_PDF};
use crate::opds::errors::DownloadError;

pub fn validate_epub_zip(path: &Path) -> Result<(), DownloadError> {
    let file = std::fs::File::open(path)?;
    let mut archive = zip::ZipArchive::new(std::io::BufReader::new(file))
        .map_err(|e| DownloadError::InvalidZip(e.to_string()))?;
    if archive.is_empty() {
        return Err(DownloadError::InvalidZip(
            "archive contains no entries".to_string(),
        ));
    }
    let mut mimetype = archive
        .by_name("mimetype")
        .map_err(|_| DownloadError::InvalidZip("missing mimetype entry".to_string()))?;
    let mut contents = String::new();
    mimetype
        .read_to_string(&mut contents)
        .map_err(|e| DownloadError::InvalidZip(format!("mimetype is not readable: {e}")))?;
    if contents.trim() != MEDIA_TYPE_EPUB {
        return Err(DownloadError::InvalidZip(format!(
            "mimetype is '{}'",
            contents.trim()
        )));
    }
    Ok(())
}

/// PDF readers accept the `%PDF-` header anywhere in the first 1024 bytes.
const PDF_HEADER_WINDOW: usize = 1024;

pub fn validate_pdf_header(path: &Path) -> Result<(), DownloadError> {
    let mut file = std::fs::File::open(path)?;
    let mut head = Vec::with_capacity(PDF_HEADER_WINDOW);
    file.by_ref()
        .take(PDF_HEADER_WINDOW as u64)
        .read_to_end(&mut head)?;
    if head.windows(5).any(|w| w == b"%PDF-") {
        Ok(())
    } else {
        Err(DownloadError::InvalidPdf(
            "missing %PDF- header".to_string(),
        ))
    }
}

/// Checks that a downloaded file is structurally what its media type says.
pub fn validate_downloaded_content(path: &Path, media_type: &str) -> Result<(), DownloadError> {
    match media_type {
        MEDIA_TYPE_EPUB => validate_epub_zip(path),
        MEDIA_TYPE_PDF => validate_pdf_header(path),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Cursor, Write};
    use tempfile::tempdir;

    fn make_epub_bytes() -> Vec<u8> {
        let cursor = Cursor::new(Vec::new());
        let mut writer = zip::ZipWriter::new(cursor);
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Stored);
        writer.start_file("mimetype", options).unwrap();
        writer.write_all(b"application/epub+zip").unwrap();
        writer.start_file("OEBPS/content.xhtml", options).unwrap();
        writer.write_all(b"<html><body>hi</body></html>").unwrap();
        writer.finish().unwrap().into_inner()
    }

    #[test]
    fn validate_epub_zip_accepts_valid_and_rejects_corrupt() {
        let dir = tempdir().unwrap();
        let good = dir.path().join("good.epub");
        std::fs::write(&good, make_epub_bytes()).unwrap();
        assert!(validate_epub_zip(&good).is_ok());

        let bad_zip = dir.path().join("bad.epub");
        std::fs::write(&bad_zip, b"not a zip").unwrap();
        assert!(matches!(
            validate_epub_zip(&bad_zip),
            Err(DownloadError::InvalidZip(_))
        ));
    }

    #[test]
    fn pdf_validation_accepts_a_pdf_header_and_rejects_other_bytes() {
        let dir = tempdir().unwrap();
        let pdf = dir.path().join("book.pdf");
        std::fs::write(&pdf, b"\n%PDF-1.7\n%\xe2\xe3\n1 0 obj").unwrap();
        assert!(validate_downloaded_content(&pdf, MEDIA_TYPE_PDF).is_ok());

        let html = dir.path().join("login.pdf");
        std::fs::write(&html, b"<html>Please sign in</html>").unwrap();
        assert!(matches!(
            validate_downloaded_content(&html, MEDIA_TYPE_PDF),
            Err(DownloadError::InvalidPdf(_))
        ));
    }

    #[test]
    fn validate_epub_zip_rejects_wrong_mimetype() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("wrong.epub");
        let cursor = Cursor::new(Vec::new());
        let mut writer = zip::ZipWriter::new(cursor);
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Stored);
        writer.start_file("mimetype", options).unwrap();
        writer.write_all(b"application/pdf").unwrap();
        let bytes = writer.finish().unwrap().into_inner();
        std::fs::write(&path, bytes).unwrap();

        assert!(matches!(
            validate_epub_zip(&path),
            Err(DownloadError::InvalidZip(_))
        ));
    }
}
