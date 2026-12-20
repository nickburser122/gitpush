import {
  useEffect,
  useEffectEvent,
  useState,
  type ComponentProps,
} from "react";
import type { GitProvider } from "../providers/types";
import { loadBlob } from "../state/staging";
import { Expired } from "../providers/http";
import Viewer from "./DiffViewer";
export function LazyViewer({
  provider,
  repo,
  expire,
  loaded,
  ...props
}: ComponentProps<typeof Viewer> & {
  provider: GitProvider;
  repo: string;
  expire: () => void;
  loaded: (before: string) => void;
}) {
  const { file } = props;
  const [error, setError] = useState("");
  const done = useEffectEvent(loaded),
    expired = useEffectEvent(expire);
  useEffect(() => {
    if (!file.pending) return;
    let active = true;
    loadBlob(provider, repo, file)
      .then((b) => {
        if (active) done(b);
      })
      .catch((e) => {
        if (active) {
          if (e instanceof Expired) expired();
          else
            setError(
              e instanceof Error ? e.message : "Unable to load baseline.",
            );
        }
      });
    return () => {
      active = false;
    };
  }, [provider, repo, file]);
  return file.pending ? (
    <section className="empty panel">{error || "Loading baseline…"}</section>
  ) : (
    <Viewer {...props} />
  );
}
