import { useRef, useState } from 'react';
import { Camera, CheckCircle2, Upload, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { formatLocalDate } from './staffDates';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function StaffReceiptView() {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;

    if (!selected.type.startsWith('image/')) {
      setError('Please choose a photo of the receipt.');
      return;
    }

    if (selected.size > MAX_FILE_BYTES) {
      setError('That photo is over 10MB. Please choose a smaller one.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setError('');
    setSaved(false);
  };

  const clearPhoto = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setError('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file || !user) return;

    setUploading(true);
    setError('');

    try {
      const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const filePath = `${user.id}/${Date.now()}-${Math.random().toString(36).substring(2, 10)}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('receipts')
        .upload(filePath, file, { cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('receipts').getPublicUrl(filePath);
      const { error: insertError } = await supabase.from('receipts').insert({
        user_id: user.id,
        receipt_url: urlData.publicUrl,
        amount: null,
        description: null,
        tag_type: null,
        receipt_date: formatLocalDate(new Date()),
      });

      if (insertError) throw insertError;
      clearPhoto();
      setSaved(true);
    } catch (uploadError) {
      console.error('Staff receipt upload failed:', uploadError);
      setError('Could not upload the receipt photo. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-xl overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Upload Receipt</h2>
          <p className="text-sm text-gray-500 mt-0.5">Upload a photo for review</p>
        </div>
        <Camera className="w-5 h-5 text-gray-400" />
      </div>

      <form onSubmit={handleSubmit} className="p-5 space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Receipt Photo</label>
          {!file ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-gray-300 rounded-lg p-7 text-center hover:border-blue-400 hover:bg-blue-50 transition-colors"
            >
              <Camera className="w-10 h-10 text-gray-400 mx-auto mb-2" />
              <span className="block text-sm text-gray-600 font-medium">Take photo or select image</span>
              <span className="block text-xs text-gray-400 mt-1">JPG, PNG, HEIC, or WebP up to 10MB</span>
            </button>
          ) : (
            <div className="relative">
              <img src={previewUrl || ''} alt="Receipt preview" className="w-full h-56 object-contain bg-gray-100 rounded-lg" />
              <button
                type="button"
                onClick={clearPhoto}
                aria-label="Remove selected photo"
                className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={!file || uploading}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold transition-colors"
        >
          <Upload className="w-4 h-4" />
          {uploading ? 'Uploading...' : 'Upload Photo'}
        </button>

        {saved && (
          <p className="flex items-center justify-center gap-2 text-emerald-600 text-sm font-medium">
            <CheckCircle2 className="w-4 h-4" /> Receipt photo submitted for review.
          </p>
        )}
      </form>
    </div>
  );
}
