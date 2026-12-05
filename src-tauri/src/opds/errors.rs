use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error, Serialize)]
pub enum OpdsTransportError {
    #[error("Authentication failed: invalid credentials")]
    AuthenticationFailed,

    #[error("Unauthorized: credentials rejected")]
    Unauthorized,

    #[error("Forbidden: account does not have access")]
    Forbidden,

    #[error("Not found")]
    NotFound,

    #[error("Rate limited: try again later")]
    RateLimited,

    #[error("Server error: {0}")]
    ServerError(u16),

    #[error("Request timeout after {0}s")]
    Timeout(u64),

    #[error("Invalid redirect: cross-origin not allowed")]
    InvalidRedirect,

    #[error("Credential exposure in URL")]
    CredentialInUrl,

    #[error("Invalid URL: {0}")]
    InvalidUrl(String),

    #[error("Feed too large: {0} bytes")]
    FeedTooLarge(u64),

    #[error("Invalid XML: {0}")]
    InvalidXml(String),

    #[error("Network error")]
    NetworkError,

    #[error("Missing acquisition URL")]
    MissingAcquisitionUrl,

    #[error("Cross-origin acquisition URL: {0}")]
    CrossOriginAcquisitionUrl(String),

    #[error("This catalog does not offer an OPDS search")]
    SearchUnavailable,
}

#[derive(Debug, Error, Serialize)]
pub enum AcquisitionError {
    #[error("No supported acquisition found")]
    NoSupportedAcquisition,

    #[error("Unsupported media type: {0}")]
    UnsupportedMediaType(String),

    #[error("Path traversal detected in filename for: {0}")]
    PathTraversal(String),

    #[error("Destination path escapes content root: {0}")]
    PathEscaped(String),

    #[error("Invalid content root: {0}")]
    InvalidContentRoot(String),

    #[error("No content root provided")]
    MissingContentRoot,
}

impl From<AcquisitionError> for String {
    fn from(err: AcquisitionError) -> Self {
        err.to_string()
    }
}

impl From<OpdsTransportError> for String {
    fn from(err: OpdsTransportError) -> Self {
        err.to_string()
    }
}

impl From<OpdsTransportError> for crate::error::AppError {
    fn from(err: OpdsTransportError) -> Self {
        crate::error::AppError::OpdsTransport(err.to_string())
    }
}

#[derive(Debug, Error, Serialize)]
pub enum DownloadError {
    #[error("Download failed: {0}")]
    Transport(String),

    #[error("Network error during download")]
    Network(String),

    #[error("Authentication failed: credentials rejected")]
    AuthFailed,

    #[error("Forbidden: account does not have access to this file")]
    Forbidden,

    #[error("Download resource not found")]
    NotFound,

    #[error("Rate limited by server, retry later")]
    RateLimited,

    #[error("Server error: HTTP {0}")]
    Server(u16),

    #[error("Content size {0} bytes exceeds maximum {1} bytes")]
    SizeExceeded(u64, u64),

    #[error("Content type mismatch: expected {0}, got {1}")]
    ContentTypeMismatch(String, String),

    #[error("Length mismatch: expected {0} bytes, received {1} bytes")]
    LengthMismatch(u64, u64),

    #[error("Hash mismatch ({0}): computed digest {1}")]
    HashMismatch(String, String),

    #[error("Invalid EPUB archive: {0}")]
    InvalidZip(String),

    #[error("Invalid PDF file: {0}")]
    InvalidPdf(String),

    #[error("Destination path invalid: {0}")]
    InvalidDestination(String),

    #[error("IO error during download")]
    IoError,

    #[error("File unexpectedly closed before completion")]
    IncompleteDownload,

    #[error("Download cancelled")]
    Cancelled,
}

impl DownloadError {
    pub fn is_retryable(&self) -> bool {
        matches!(
            self,
            DownloadError::Network(_) | DownloadError::Server(_) | DownloadError::RateLimited
        )
    }
}

impl From<DownloadError> for crate::error::AppError {
    fn from(err: DownloadError) -> Self {
        crate::error::AppError::OpdsTransport(err.to_string())
    }
}

impl From<std::io::Error> for DownloadError {
    fn from(_: std::io::Error) -> Self {
        DownloadError::IoError
    }
}
