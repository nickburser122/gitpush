import dynamic from "next/dynamic";
const CodeEditor = dynamic(() => import("../CodeEditor"), {
  ssr: false,
  loading: () => <p>Loading editor…</p>,
});
import { Trash2 } from "lucide-react";
import { encode } from "@/core/base64";
import type { Input } from "@/state/staging";
import type { FileChange } from "@/core/types";
export function EditFile({
  modal,
  path,
  setPath,
  draft,
  setDraft,
  file,
  run,
  add,
}: {
  modal: string;
  path: string;
  setPath: (v: string) => void;
  draft: string;
  setDraft: (v: string) => void;
  file: FileChange;
  run: (label: string, fn: () => Promise<void>) => void;
  add: (input: Input[]) => Promise<void>;
}) {
  return (
    <>
      <input
        placeholder="Path, e.g. src/index.ts"
        disabled={modal === "Edit file"}
        value={path}
        onChange={(e) => setPath(e.target.value)}
      />
      <CodeEditor value={draft} onChange={setDraft} />
      {modal === "Edit file" && file.before !== null && (
        <button
          onClick={() =>
            window.confirm(
              `Replace this draft with a deletion? Pushing deletes ${path} from the remote branch.`,
            ) && run("Updating", () => add([{ path, after: null }]))
          }
        >
          <Trash2 />
          Mark for deletion
        </button>
      )}
      <button
        className="primary"
        onClick={() =>
          run("Comparing", () => add([{ path, after: encode(draft) }]))
        }
      >
        Review changes
      </button>
    </>
  );
}
