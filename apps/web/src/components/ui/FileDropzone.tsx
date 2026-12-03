import { Camera, ExternalLink, FileText, Trash2, UploadCloud } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { openAttachment } from '../../lib/api';
import {
  ATTACHMENT_KIND_LABELS,
  formatBytes,
  type AttachmentItem,
  type AttachmentKind,
} from '../../lib/doc-status';
import { Button } from './Button';
import { Select } from './Select';
import { useToast } from './Toast';

const ALLOWED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

export interface StagedAttachment {
  id: string;
  file: File;
  kind: AttachmentKind;
}

interface FileDropzoneProps<K extends AttachmentKind> {
  allowedKinds: readonly K[];
  defaultKind: K;
  attachments?: AttachmentItem[];
  stagedFiles?: StagedAttachment[];
  onUpload?: (file: File, kind: K, onProgress: (pct: number) => void) => Promise<void>;
  onStageAdd?: (file: File, kind: K) => void;
  onStageRemove?: (stagedId: string) => void;
  onDeleteAttachment?: (attachmentId: string) => Promise<void>;
  disabled?: boolean;
}

export function FileDropzone<K extends AttachmentKind>({
  allowedKinds,
  defaultKind,
  attachments = [],
  stagedFiles = [],
  onUpload,
  onStageAdd,
  onStageRemove,
  onDeleteAttachment,
  disabled,
}: FileDropzoneProps<K>) {
  const toast = useToast();
  const fileInputId = useId();
  const cameraInputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const [kind, setKind] = useState<K>(defaultKind);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0 || disabled) return;
    setError(null);

    for (const file of Array.from(fileList)) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setError('Only PDF, JPG, PNG, and WEBP files are allowed.');
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError('File is too large. Maximum size is 5 MB.');
        continue;
      }

      if (onUpload) {
        try {
          setProgress(0);
          await onUpload(file, kind, setProgress);
          toast.success(`${file.name} uploaded.`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Could not upload file.';
          setError(msg);
          toast.error(msg);
        } finally {
          setProgress(null);
        }
      } else if (onStageAdd) {
        onStageAdd(file, kind);
      }
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void handleFiles(e.dataTransfer.files);
  }

  async function handleOpen(att: AttachmentItem) {
    try {
      await openAttachment(att.id, att.fileName);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open document.');
    }
  }

  async function handleDelete(attachmentId: string) {
    if (!onDeleteAttachment) return;
    try {
      setDeletingId(attachmentId);
      await onDeleteAttachment(attachmentId);
      toast.success('Document removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove document.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[220px_1fr] sm:items-end">
        <Select
          label="Document type"
          value={kind}
          onChange={(e) => setKind(e.target.value as K)}
          disabled={disabled || progress !== null}
        >
          {allowedKinds.map((k) => (
            <option key={k} value={k}>
              {ATTACHMENT_KIND_LABELS[k]}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={disabled || progress !== null}
            onClick={() => fileRef.current?.click()}
          >
            <UploadCloud className="size-4" aria-hidden /> Choose file
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={disabled || progress !== null}
            onClick={() => cameraRef.current?.click()}
          >
            <Camera className="size-4" aria-hidden /> Take photo
          </Button>
        </div>
      </div>

      <input
        ref={fileRef}
        id={fileInputId}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        multiple={!onUpload}
        className="sr-only"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraRef}
        id={cameraInputId}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-lg border-2 border-dashed p-5 text-center transition-colors ${
          dragging ? 'border-primary bg-primary-soft/40' : 'border-border bg-surface-2/40'
        }`}
      >
        <UploadCloud className="mx-auto size-6 text-muted" aria-hidden />
        <p className="mt-2 text-sm font-medium text-text">
          Drag and drop a PDF, JPG, PNG, or WEBP file here
        </p>
        <p className="mt-0.5 text-xs text-muted">Maximum 5 MB per file.</p>

        {progress !== null && (
          <div className="mx-auto mt-3 max-w-xs space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-xs text-muted">Uploading… {progress}%</p>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20">
          {error}
        </p>
      )}

      {(attachments.length > 0 || stagedFiles.length > 0) && (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {stagedFiles.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="size-4 shrink-0 text-muted" aria-hidden />
                <div className="min-w-0">
                  <p className="truncate font-medium text-text">{item.file.name}</p>
                  <p className="text-xs text-muted">
                    {ATTACHMENT_KIND_LABELS[item.kind]} · {formatBytes(item.file.size)} · Ready to upload
                  </p>
                </div>
              </div>
              {onStageRemove && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove ${item.file.name}`}
                  onClick={() => onStageRemove(item.id)}
                >
                  <Trash2 className="size-4 text-danger" aria-hidden />
                </Button>
              )}
            </li>
          ))}

          {attachments.map((att) => (
            <li key={att.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="size-4 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0">
                  <p className="truncate font-medium text-text">{att.fileName}</p>
                  <p className="text-xs text-muted">
                    {ATTACHMENT_KIND_LABELS[att.kind]} · {formatBytes(att.sizeBytes)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleOpen(att)}
                >
                  <ExternalLink className="size-4" aria-hidden /> Open
                </Button>
                {onDeleteAttachment && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    loading={deletingId === att.id}
                    aria-label={`Delete ${att.fileName}`}
                    onClick={() => void handleDelete(att.id)}
                  >
                    <Trash2 className="size-4 text-danger" aria-hidden />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
