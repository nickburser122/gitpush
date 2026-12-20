import { X } from "lucide-react";
export function Toast({
  notice,
  close,
}: {
  notice: string;
  close: () => void;
}) {
  return (
    <button role="status" className="toast" onClick={close}>
      {notice}
      <X />
    </button>
  );
}
