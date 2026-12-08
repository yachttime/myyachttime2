import { useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { ReceiptUploadModal } from '../ReceiptsView';

export function StaffReceiptView() {
  const [showUploadModal, setShowUploadModal] = useState(true);
  const [saved, setSaved] = useState(false);

  return (
    <div className="space-y-4">
      {saved && (
        <div className="flex items-center gap-2 p-3 bg-emerald-900/40 border border-emerald-700/50 rounded-lg text-emerald-300 text-sm">
          <CheckCircle2 className="w-4 h-4" />
          Receipt uploaded successfully.
        </div>
      )}

      {showUploadModal ? (
        <ReceiptUploadModal
          onClose={() => setShowUploadModal(false)}
          onSuccess={() => {
            setShowUploadModal(false);
            setSaved(true);
          }}
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setSaved(false);
            setShowUploadModal(true);
          }}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          Upload Receipt
        </button>
      )}
    </div>
  );
}
