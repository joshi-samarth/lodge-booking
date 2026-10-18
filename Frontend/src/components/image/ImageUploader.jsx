import { useState, useEffect, useRef } from 'react';
import { X, UploadCloud, AlertCircle, CheckCircle2, RotateCw } from 'lucide-react';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_BATCH_FILES = 5;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export default function ImageUploader({
  onUpload,
  isUploading = false,
  maxAllowed = MAX_BATCH_FILES,
  currentImageCount = 0,
}) {
  const fileInputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [fileErrors, setFileErrors] = useState([]);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  // Maximum remaining files that can be selected
  const availableSlots = Math.max(0, maxAllowed - currentImageCount - selectedFiles.length);

  // Clean up Object URLs when files change or on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      selectedFiles.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, [selectedFiles]);

  const validateAndAddFiles = (newFileList) => {
    setFileErrors([]);
    setUploadError('');
    setUploadSuccess('');

    const filesArray = Array.from(newFileList);
    if (filesArray.length === 0) return;

    const errors = [];
    const validNewItems = [];
    let currentTotal = currentImageCount + selectedFiles.length;

    for (const file of filesArray) {
      if (currentTotal >= maxAllowed) {
        errors.push({
          fileName: file.name,
          reason: `Maximum limit of ${maxAllowed} total images reached.`,
        });
        continue;
      }

      const extension = file.name.split('.').pop().toLowerCase();
      const isValidMime =
        ALLOWED_MIME_TYPES.includes(file.type.toLowerCase()) ||
        ['jpeg', 'jpg', 'png', 'webp'].includes(extension);

      if (!isValidMime) {
        errors.push({
          fileName: file.name,
          reason: 'Unsupported format. Only JPEG, PNG, and WebP are permitted.',
        });
        continue;
      }

      if (file.size > MAX_FILE_SIZE) {
        errors.push({
          fileName: file.name,
          reason: `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds 5 MB limit.`,
        });
        continue;
      }

      // Check duplicate in current selection
      const isDuplicate = selectedFiles.some(
        (item) => item.file.name === file.name && item.file.size === file.size
      );
      if (isDuplicate) {
        errors.push({
          fileName: file.name,
          reason: 'Already selected in this upload batch.',
        });
        continue;
      }

      validNewItems.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
      currentTotal++;
    }

    if (errors.length > 0) {
      setFileErrors(errors);
    }

    if (validNewItems.length > 0) {
      setSelectedFiles((prev) => [...prev, ...validNewItems]);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files) {
      validateAndAddFiles(e.target.files);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files) {
      validateAndAddFiles(e.dataTransfer.files);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const removeFile = (idToRemove) => {
    setSelectedFiles((prev) => {
      const itemToRemove = prev.find((item) => item.id === idToRemove);
      if (itemToRemove?.previewUrl) {
        URL.revokeObjectURL(itemToRemove.previewUrl);
      }
      return prev.filter((item) => item.id !== idToRemove);
    });
    setUploadError('');
    setUploadSuccess('');
  };

  const handleStartUpload = async () => {
    if (selectedFiles.length === 0 || isUploading) return;
    setFileErrors([]);
    setUploadError('');
    setUploadSuccess('');
    setUploadProgress(0);

    const formData = new FormData();
    selectedFiles.forEach((item) => {
      formData.append('images', item.file);
    });

    const onProgress = (progressEvent) => {
      if (progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        setUploadProgress(percent);
      }
    };

    try {
      await onUpload(formData, onProgress);
      // Revoke preview URLs after successful upload
      selectedFiles.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      const count = selectedFiles.length;
      setSelectedFiles([]);
      setUploadProgress(0);
      setUploadSuccess(`Successfully uploaded and verified ${count} ${count === 1 ? 'image' : 'images'}.`);
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Upload failed. Your selected files are preserved so you can retry.';
      setUploadError(msg);
      // Keep selectedFiles intact so user can retry safely
    }
  };

  return (
    <div className="bg-white dark:bg-[#1B2A32] rounded-2xl border border-[#DCD7CF] dark:border-[#40515A] p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            Upload Gallery Photos
          </h3>
          <p className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-0.5">
            Select up to {maxAllowed} images total (JPEG, PNG, WebP — max 5 MB each).
          </p>
        </div>
        <div className="flex items-center gap-2">
          {currentImageCount > 0 && (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#F7F5F0] dark:bg-[#243640] text-[#1F3442] dark:text-[#F7F5F0] border border-[#DCD7CF] dark:border-[#40515A]">
              Existing: {currentImageCount} / {maxAllowed}
            </span>
          )}
          {selectedFiles.length > 0 && (
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#B77952]/10 dark:bg-[#B77952]/25 text-[#B77952] dark:text-[#D79B72] border border-[#B77952]/30">
              Selected: {selectedFiles.length}
            </span>
          )}
        </div>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => {
          if (availableSlots > 0 && !isUploading) {
            fileInputRef.current?.click();
          }
        }}
        className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all ${
          availableSlots <= 0
            ? 'opacity-60 cursor-not-allowed border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0]/50 dark:bg-[#101A20]/50'
            : dragOver
            ? 'border-[#B77952] dark:border-[#D79B72] bg-[#B77952]/10 dark:bg-[#B77952]/20 scale-[0.99] cursor-pointer'
            : 'border-[#DCD7CF] dark:border-[#40515A] hover:border-[#B77952] dark:hover:border-[#D79B72] bg-[#F7F5F0]/30 dark:bg-[#101A20]/40 cursor-pointer'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          onChange={handleFileChange}
          className="hidden"
          disabled={availableSlots <= 0 || isUploading}
        />
        <div className="w-12 h-12 rounded-2xl bg-[#F7F5F0] dark:bg-[#243640] text-[#B77952] dark:text-[#D79B72] flex items-center justify-center mx-auto mb-3">
          <UploadCloud className="w-6 h-6" />
        </div>
        <p className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0]">
          {availableSlots <= 0
            ? 'Maximum image capacity reached'
            : 'Click to browse or drag & drop images here'}
        </p>
        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-1">
          Supports JPG, PNG, WebP up to 5 MB per file
        </p>
      </div>

      {/* File-Specific Validation Failures */}
      {fileErrors.length > 0 && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-rose-900 dark:text-rose-200">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              File validation notices:
            </span>
            <button
              type="button"
              onClick={() => setFileErrors([])}
              className="text-rose-700 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-100 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <ul className="text-xs text-rose-800 dark:text-rose-300 list-disc list-inside space-y-0.5 pl-1">
            {fileErrors.map((err, idx) => (
              <li key={idx}>
                <span className="font-semibold">{err.fileName}</span>: {err.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Upload Error Banner with Retry */}
      {uploadError && (
        <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-rose-900 dark:text-rose-100">Upload failed: </span>
              <span className="text-rose-800 dark:text-rose-200">{uploadError}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleStartUpload}
              disabled={isUploading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isUploading ? 'animate-spin' : ''}`} />
              Retry Upload
            </button>
            <button
              type="button"
              onClick={() => setUploadError('')}
              className="p-1 text-rose-600 dark:text-rose-400 hover:text-rose-900 dark:hover:text-rose-100 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Verified Success Notice */}
      {uploadSuccess && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl text-xs font-medium text-emerald-900 dark:text-emerald-100 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            {uploadSuccess}
          </span>
          <button
            type="button"
            onClick={() => setUploadSuccess('')}
            className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Selected Previews Grid */}
      {selectedFiles.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-[#DCD7CF] dark:border-[#40515A]">
          <p className="text-xs font-bold text-[#1F3442] dark:text-[#F7F5F0] uppercase tracking-wider">
            Ready for Upload ({selectedFiles.length})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {selectedFiles.map((item) => (
              <div
                key={item.id}
                className="relative group rounded-xl overflow-hidden border border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0] dark:bg-[#101A20] aspect-square"
              >
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeFile(item.id)}
                  disabled={isUploading}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#1F3442]/90 hover:bg-rose-600 text-white flex items-center justify-center transition-colors shadow-md disabled:opacity-50 cursor-pointer"
                  title="Remove from upload batch"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <div className="absolute bottom-0 inset-x-0 bg-[#1F3442]/90 p-1 text-[10px] text-[#F7F5F0] truncate px-2 font-mono">
                  {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                </div>
              </div>
            ))}
          </div>

          {/* Upload Progress Bar */}
          {isUploading && (
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs font-semibold text-[#B77952] dark:text-[#D79B72]">
                <span>Uploading files to Cloudinary...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-[#F0EBE4] dark:bg-[#243640] h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#B77952] h-full transition-all duration-200 rounded-full"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Upload Button */}
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={handleStartUpload}
              disabled={isUploading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#1F3442] text-white dark:bg-[#B77952] dark:text-[#101A20] hover:bg-[#1F3442]/90 dark:hover:bg-[#B77952]/90 active:scale-98 transition-all shadow-md disabled:opacity-50 cursor-pointer"
            >
              {isUploading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white dark:border-[#101A20] border-t-transparent rounded-full animate-spin" />
                  <span>Uploading Batch...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="w-4 h-4" />
                  <span>
                    Upload {selectedFiles.length} {selectedFiles.length === 1 ? 'Image' : 'Images'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
