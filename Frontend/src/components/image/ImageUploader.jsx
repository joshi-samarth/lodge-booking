import { useState, useEffect, useRef } from 'react';
import { X, UploadCloud, AlertCircle } from 'lucide-react';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_BATCH_FILES = 5;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export default function ImageUploader({ onUpload, isUploading = false }) {
  const fileInputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [validationError, setValidationError] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);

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
    setValidationError('');
    const filesArray = Array.from(newFileList);

    if (filesArray.length === 0) return;

    if (selectedFiles.length + filesArray.length > MAX_BATCH_FILES) {
      setValidationError(`Maximum of ${MAX_BATCH_FILES} images allowed per upload request.`);
      return;
    }

    const validNewItems = [];
    let errorMsg = '';

    for (const file of filesArray) {
      const extension = file.name.split('.').pop().toLowerCase();
      const isValidMime = ALLOWED_MIME_TYPES.includes(file.type.toLowerCase()) || ['jpeg', 'jpg', 'png', 'webp'].includes(extension);

      if (!isValidMime) {
        errorMsg = `"${file.name}" has an unsupported format. Allowed: JPEG, PNG, WebP.`;
        break;
      }

      if (file.size > MAX_FILE_SIZE) {
        errorMsg = `"${file.name}" exceeds the maximum size limit of 5 MB.`;
        break;
      }

      // Check duplicate in current selection
      const isDuplicate = selectedFiles.some((item) => item.file.name === file.name && item.file.size === file.size);
      if (isDuplicate) {
        errorMsg = `"${file.name}" is already selected in this batch.`;
        break;
      }

      validNewItems.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (errorMsg) {
      setValidationError(errorMsg);
    } else {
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
  };

  const handleStartUpload = async () => {
    if (selectedFiles.length === 0 || isUploading) return;
    setValidationError('');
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
      setSelectedFiles([]);
      setUploadProgress(0);
    } catch (err) {
      console.error('Upload failed:', err);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Upload Gallery Photos</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Select up to {MAX_BATCH_FILES} images (JPEG, PNG, WebP — max 5MB each).
          </p>
        </div>
        {selectedFiles.length > 0 && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
            {selectedFiles.length} / {MAX_BATCH_FILES} Selected
          </span>
        )}
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${dragOver
            ? 'border-purple-500 bg-purple-50/50 scale-[0.99]'
            : 'border-slate-300 hover:border-purple-400 bg-slate-50/50 hover:bg-slate-100/50'
          }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          onChange={handleFileChange}
          className="hidden"
          disabled={isUploading}
        />
        <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center mx-auto mb-3">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
        </div>
        <p className="text-xs font-bold text-slate-700">
          Click to browse or drag & drop images here
        </p>
        <p className="text-[11px] text-slate-400 mt-1">
          Supports JPG, PNG, WEBP up to 5MB
        </p>
      </div>

      {/* Client Validation Error */}
      {validationError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-800 flex items-center justify-between">
          <span>{validationError}</span>
          <button
            type="button"
            onClick={() => setValidationError('')}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Selected Previews Grid */}
      {selectedFiles.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Ready for Upload
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {selectedFiles.map((item) => (
              <div
                key={item.id}
                className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-square"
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
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-rose-600 text-white flex items-center justify-center transition-colors shadow-md disabled:opacity-50"
                  title="Remove from upload batch"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <div className="absolute bottom-0 inset-x-0 bg-slate-900/80 p-1 text-[10px] text-slate-200 truncate px-2 font-mono">
                  {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                </div>
              </div>
            ))}
          </div>

          {/* Upload Progress Bar */}
          {isUploading && (
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs font-semibold text-purple-700">
                <span>Uploading files to Cloudinary...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-purple-600 h-full transition-all duration-200 rounded-full"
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-purple-600 text-white hover:bg-purple-700 active:scale-98 transition-all shadow-md shadow-purple-600/30 disabled:opacity-50"
            >
              {isUploading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Uploading Batch...</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                    />
                  </svg>
                  <span>Upload {selectedFiles.length} {selectedFiles.length === 1 ? 'Image' : 'Images'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
