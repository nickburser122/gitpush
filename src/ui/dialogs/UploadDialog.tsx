import { Upload, FolderUp } from "lucide-react";

export function UploadDialog({
  modal,
  uploads,
  setUploads,
  prefix,
  setPrefix,
  trigger,
  upload,
}: {
  modal: string;
  uploads: File[];
  setUploads: (v: File[]) => void;
  prefix: string;
  setPrefix: (v: string) => void;
  trigger: (v: string) => void;
  upload: () => void;
}) {
  return (
    <>
      <p>
        {modal === "Upload folder"
          ? "Select a folder. Its contents are mapped relative to the folder root."
          : "Choose files to compare against the selected branch."}{" "}
        No file-count cap. Up to 2.8 MB per file. Git metadata, .env files and
        dependencies are skipped. Matching drafts are replaced.
      </p>
      <input
        key={modal}
        type="file"
        multiple
        {...(modal === "Upload folder" ? { webkitdirectory: "" } : {})}
        onChange={(e) => setUploads(Array.from(e.target.files || []))}
      />
      {uploads.length > 0 && (
        <div className="review">
          <b>
            {uploads.length} selected ·{" "}
            {(uploads.reduce((n, f) => n + f.size, 0) / 1000000).toFixed(2)} MB
          </b>
          {uploads.slice(0, 30).map((f, i) => (
            <div key={i}>
              {f.webkitRelativePath?.split("/").slice(1).join("/") || f.name}
            </div>
          ))}
          {uploads.length > 30 && `… and ${uploads.length - 30} more`}
        </div>
      )}
      <button
        className="secondary"
        onClick={() =>
          trigger(modal === "Upload files" ? "Upload folder" : "Upload files")
        }
      >
        {modal === "Upload files" ? (
          <>
            <FolderUp />
            Choose a folder instead
          </>
        ) : (
          <>
            <Upload />
            Choose individual files
          </>
        )}
      </button>
      <input
        placeholder="Destination folder (optional)"
        value={prefix}
        onChange={(e) => setPrefix(e.target.value)}
      />
      <button disabled={!uploads.length} className="primary" onClick={upload}>
        Review changes
      </button>
    </>
  );
}
