"use client";

import { FileText, UploadCloud, X } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { formatFileSize } from "@/lib/client";
import { MAX_RESUME_BYTES } from "@/lib/types";

// Returns an error message, or null when the file is acceptable.
export function checkResume(file: File): string | null {
  if (!/\.(pdf|docx)$/i.test(file.name)) return "Resume must be a .pdf or .docx file";
  if (file.size === 0) return "The file is empty";
  if (file.size > MAX_RESUME_BYTES) return "Resume must be 5 MB or smaller";
  return null;
}

interface Props {
  file: File | null;
  onChange: (file: File | null) => void;
  // Server-side validation message for the resume field.
  error?: string;
}

export function ResumeDropzone({ file, onChange, error }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const message = localError ?? error;

  function accept(candidate: File | undefined) {
    if (!candidate) return;
    const problem = checkResume(candidate);
    setLocalError(problem);
    if (!problem) onChange(candidate);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    accept(event.dataTransfer.files[0]);
  }

  function clear() {
    setLocalError(null);
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">
        Resume <span className="font-normal text-slate-400">(PDF or DOCX, required)</span>
      </span>

      {file ? (
        <div className="flex items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5">
          <FileText className="size-5 shrink-0 text-indigo-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
            <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
          </div>
          <button
            type="button"
            onClick={clear}
            aria-label="Remove resume"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-200"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-600/20 ${
            dragging ? "border-indigo-500 bg-indigo-50" : "border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50"
          } ${message ? "border-red-300" : ""}`}
        >
          <UploadCloud className="size-6 text-indigo-500" aria-hidden />
          <span className="text-sm text-slate-700">
            <span className="font-medium text-indigo-700">Choose a file</span> or drag it here
          </span>
          <span className="text-xs text-slate-500">PDF or DOCX, up to 5 MB</span>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            aria-invalid={Boolean(message)}
            aria-describedby={message ? `${inputId}-error` : undefined}
            onChange={(e) => accept(e.target.files?.[0])}
          />
        </label>
      )}

      {message && (
        <p id={`${inputId}-error`} role="alert" className="mt-1 text-xs text-red-600">
          {message}
        </p>
      )}
    </div>
  );
}
