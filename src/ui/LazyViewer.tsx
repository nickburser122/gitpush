import {
  useRef,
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
  blocked,
  provider,
  repo,
  expire,
  loaded,
  ...props
}: ComponentProps<typeof Viewer> & {
  blocked: boolean;
  provider: GitProvider;
  repo: string;
  expire: () => void;
  loaded: (before: string) => void;
}) {
  const { file } = props;
  const [error, setError] = useState("");
  const done = useEffectEvent(loaded),
    expired = useEffectEvent(expire);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!file.pending || blocked || error || !panel.current) return;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!active || !entry.isIntersecting) return;
      observer.disconnect();
      loadBlob(provider, repo, file)
        .then((b) => {
          if (active) done(b);
        })
        .catch((e) => {
          if (!active) return;
          if (e instanceof Expired) expired();
          else
            setError(
              e instanceof Error ? e.message : "Unable to load baseline.",
            );
        });
    });
    observer.observe(panel.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [provider, repo, file, blocked, error]);
  return file.pending ? (
    <section ref={panel} className="empty panel">
      {error || "Loading baseline…"}
      {error && (
        <button className="secondary" onClick={() => setError("")}>
          Retry preview
        </button>
      )}
    </section>
  ) : (
    <Viewer {...props} />
  );
}
