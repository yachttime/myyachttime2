import React, { useState, useEffect, useRef } from 'react';
import { X, Mail, Loader2, Send, Paperclip, File as FileIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useConfirm } from '../hooks/useConfirm';

interface EmailComposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipients: Array<{ email: string; name: string }>;
  ccRecipients?: string[];
  yachtName?: string;
  allowRecipientSelection?: boolean;
  defaultSubject?: string;
  defaultMessage?: string;
}

interface Attachment {
  filename: string;
  content: string;
  contentType: string;
  size: number;
}

export function EmailComposeModal({ isOpen, onClose, recipients, ccRecipients = [], yachtName, allowRecipientSelection = false, defaultSubject = '', defaultMessage = '' }: EmailComposeModalProps) {
  const { confirm, ConfirmDialog } = useConfirm();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [selectedRecipients, setSelectedRecipients] = useState<Set<string>>(new Set());
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sendInFlightRef = useRef(false);
  const [manualCc, setManualCc] = useState<string[]>([]);
  const [ccInput, setCcInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (allowRecipientSelection && recipients.length > 0) {
        setSelectedRecipients(new Set(recipients.map(r => r.email)));
      }
      if (defaultSubject) setSubject(defaultSubject);
      if (defaultMessage) setMessage(defaultMessage);
    }
  }, [isOpen, recipients, allowRecipientSelection, defaultSubject, defaultMessage]);

  if (!isOpen) return null;

  const toggleRecipient = (email: string) => {
    const newSelected = new Set(selectedRecipients);
    if (newSelected.has(email)) {
      newSelected.delete(email);
    } else {
      newSelected.add(email);
    }
    setSelectedRecipients(newSelected);
  };

  const toggleAll = () => {
    if (selectedRecipients.size === recipients.length) {
      setSelectedRecipients(new Set());
    } else {
      setSelectedRecipients(new Set(recipients.map(r => r.email)));
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const maxSize = 4 * 1024 * 1024;
    const newAttachments: Attachment[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      if (file.size > maxSize) {
        alert(`File "${file.name}" is too large. Maximum attachment size is 4MB.`);
        continue;
      }

      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result as string;
            const base64Content = result.split(',')[1];
            resolve(base64Content);
          };
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        newAttachments.push({
          filename: file.name,
          content: base64,
          contentType: file.type || 'application/octet-stream',
          size: file.size,
        });
      } catch (error) {
        console.error('Error reading file:', error);
        alert(`Failed to read file "${file.name}"`);
      }
    }

    setAttachments([...attachments, ...newAttachments]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments(attachments.filter((_, i) => i !== index));
  };

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const addCcEmail = () => {
    const trimmed = ccInput.trim();
    if (!trimmed) return;
    if (!emailRegex.test(trimmed)) {
      alert('Please enter a valid email address');
      return;
    }
    if (manualCc.includes(trimmed) || ccRecipients.includes(trimmed)) {
      alert('This email is already in the CC list');
      return;
    }
    setManualCc([...manualCc, trimmed]);
    setCcInput('');
  };

  const removeCcEmail = (index: number) => {
    setManualCc(manualCc.filter((_, i) => i !== index));
  };

  const handleCcKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCcEmail();
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const handleSend = async () => {
    if (sendInFlightRef.current) return;
    if (!subject.trim() || !message.trim()) {
      alert('Please enter both subject and message');
      return;
    }

    const finalRecipients = allowRecipientSelection
      ? recipients.filter(r => selectedRecipients.has(r.email))
      : recipients;

    if (finalRecipients.length === 0) {
      alert('Please select at least one recipient');
      return;
    }

    sendInFlightRef.current = true;
    setSending(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        throw new Error('Your session has expired. Please sign in again and try sending the email again.');
      }

      let response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-bulk-email`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            recipients: finalRecipients.map(r => r.email),
            cc_recipients: [...ccRecipients, ...manualCc],
            subject,
            message,
            yacht_name: yachtName,
            attachments: attachments.length > 0 ? attachments : undefined,
          }),
        }
      );

      if (response.status === 401) {
        const { data: refreshedSession } = await supabase.auth.refreshSession();
        if (refreshedSession?.access_token) {
          response = await fetch(
            `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-bulk-email`,
            {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${refreshedSession.access_token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                recipients: finalRecipients.map(r => r.email),
                cc_recipients: [...ccRecipients, ...manualCc],
                subject,
                message,
                yacht_name: yachtName,
                attachments: attachments.length > 0 ? attachments : undefined,
              }),
            }
          );
        }
      }

      if (!response.ok) {
        let errorMessage = 'Failed to send emails';
        try {
          const errorBody = await response.json();
          if (errorBody && typeof errorBody.error === 'string') {
            errorMessage = errorBody.error;
          }
          if (response.status === 429 || errorMessage.toLowerCase().includes('too many requests')) {
            errorMessage = 'Email service rate limit reached. Please wait a few seconds before trying again.';
          }
        } catch {
          // response body wasn't JSON; keep default message
        }
        throw new Error(errorMessage);
      }

      alert(`Email sent successfully to ${finalRecipients.length} recipient${finalRecipients.length > 1 ? 's' : ''}!`);
      onClose();
      setSubject('');
      setMessage('');
      setSelectedRecipients(new Set());
      setAttachments([]);
      setManualCc([]);
      setCcInput('');
    } catch (error) {
      console.error('Error sending email:', error);
      const msg = error instanceof Error ? error.message : 'Failed to send email';
      if (msg.toLowerCase().includes('session')) {
        alert(`${msg}\n\nClick OK, then sign in again. Your email content will be preserved so you can resend it after signing back in.`);
      } else {
        alert(msg);
      }
    } finally {
      sendInFlightRef.current = false;
      setSending(false);
    }
  };

  const handleClose = async () => {
    if (sending) return;

    if (subject || message || attachments.length > 0 || manualCc.length > 0) {
      if (!await confirm({ message: 'Discard unsent email?', variant: 'warning' })) {
        return;
      }
    }

    setSubject('');
    setMessage('');
    setSelectedRecipients(new Set());
    setAttachments([]);
    setManualCc([]);
    setCcInput('');
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-800 rounded-2xl border border-slate-700 shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-gradient-to-r from-blue-500/20 to-indigo-500/20 border-b border-slate-700 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Mail className="w-6 h-6 text-blue-400" />
            <h2 className="text-xl font-bold text-white">Compose Email</h2>
          </div>
          <button
            onClick={handleClose}
            disabled={sending}
            className="text-slate-400 hover:text-white transition-colors disabled:opacity-50"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-slate-900/50 rounded-lg p-4 border border-slate-700">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm text-slate-400">
                Recipients: {allowRecipientSelection && `(${selectedRecipients.size} of ${recipients.length} selected)`}
              </p>
              {allowRecipientSelection && recipients.length > 1 && (
                <button
                  onClick={toggleAll}
                  disabled={sending}
                  className="text-xs text-cyan-400 hover:text-cyan-300 font-medium transition-colors disabled:opacity-50"
                >
                  {selectedRecipients.size === recipients.length ? 'Deselect All' : 'Select All'}
                </button>
              )}
            </div>

            {allowRecipientSelection ? (
              <div className="space-y-2">
                {recipients.map((recipient, index) => (
                  <label
                    key={index}
                    className={`flex items-center gap-3 p-3 rounded-lg border transition-all cursor-pointer ${
                      selectedRecipients.has(recipient.email)
                        ? 'bg-blue-500/20 border-blue-500/50 text-blue-300'
                        : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:border-slate-600'
                    } ${sending ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedRecipients.has(recipient.email)}
                      onChange={() => toggleRecipient(recipient.email)}
                      disabled={sending}
                      className="w-4 h-4 rounded border-slate-600 bg-slate-700 text-blue-500 focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                    />
                    <div className="flex-1">
                      <div className="font-medium">{recipient.name}</div>
                      <div className="text-xs text-slate-400">{recipient.email}</div>
                    </div>
                  </label>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {recipients.map((recipient, index) => (
                  <div
                    key={index}
                    className="bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full text-sm border border-blue-500/30"
                  >
                    {recipient.name} ({recipient.email})
                  </div>
                ))}
              </div>
            )}

            {ccRecipients.length > 0 && (
              <>
                <p className="text-sm text-slate-400 mt-3 mb-2">CC:</p>
                <div className="flex flex-wrap gap-2">
                  {ccRecipients.map((email, index) => (
                    <div
                      key={index}
                      className="bg-slate-700/50 text-slate-300 px-3 py-1 rounded-full text-sm border border-slate-600"
                    >
                      {email}
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="mt-3">
              <p className="text-sm text-slate-400 mb-2">
                CC External {manualCc.length > 0 ? `(${manualCc.length})` : ''}
              </p>
              {manualCc.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {manualCc.map((email, index) => (
                    <div
                      key={index}
                      className="bg-amber-500/20 text-amber-300 px-3 py-1 rounded-full text-sm border border-amber-500/30 flex items-center gap-1.5"
                    >
                      {email}
                      <button
                        type="button"
                        onClick={() => removeCcEmail(index)}
                        disabled={sending}
                        className="hover:text-red-400 transition-colors disabled:opacity-50"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="email"
                  value={ccInput}
                  onChange={(e) => setCcInput(e.target.value)}
                  onKeyDown={handleCcKeyDown}
                  placeholder="Enter email address to CC..."
                  disabled={sending}
                  className="flex-1 px-3 py-2 bg-slate-800/50 border border-slate-600 rounded-lg text-white text-sm placeholder-slate-500 focus:border-amber-500 focus:ring-1 focus:ring-amber-500/20 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <button
                  type="button"
                  onClick={addCcEmail}
                  disabled={sending || !ccInput.trim()}
                  className="px-3 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-sm font-medium rounded-lg border border-amber-500/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Subject
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Enter email subject..."
              disabled={sending}
              className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Message
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Type your message here..."
              rows={12}
              disabled={sending}
              className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none resize-none disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <label className="block text-sm font-medium text-slate-300">
                  Attachments
                </label>
                {attachments.length > 0 && (() => {
                  const totalBytes = attachments.reduce((sum, a) => sum + a.size, 0);
                  const limitBytes = 4 * 1024 * 1024;
                  const overLimit = totalBytes > limitBytes;
                  return (
                    <span className={`text-xs font-medium ${overLimit ? 'text-red-400' : totalBytes > limitBytes * 0.75 ? 'text-yellow-400' : 'text-slate-400'}`}>
                      {formatFileSize(totalBytes)} / 4 MB total{overLimit ? ' — exceeds limit!' : ''}
                    </span>
                  );
                })()}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileSelect}
                disabled={sending}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={sending}
                className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-sm rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Paperclip className="w-4 h-4" />
                Add Files
              </button>
            </div>

            {attachments.length > 0 && (
              <div className="space-y-2">
                {attachments.map((attachment, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 p-3 bg-slate-900/50 border border-slate-700 rounded-lg"
                  >
                    <FileIcon className="w-5 h-5 text-blue-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-white truncate">
                        {attachment.filename}
                      </div>
                      <div className="text-xs text-slate-400">
                        {formatFileSize(attachment.size)}
                      </div>
                    </div>
                    <button
                      onClick={() => removeAttachment(index)}
                      disabled={sending}
                      className="text-slate-400 hover:text-red-400 transition-colors disabled:opacity-50"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <button
              onClick={handleClose}
              disabled={sending}
              className="flex-1 px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              onClick={handleSend}
              disabled={
                sending ||
                !subject.trim() ||
                !message.trim() ||
                (allowRecipientSelection && selectedRecipients.size === 0) ||
                attachments.reduce((sum, a) => sum + a.size, 0) > 4 * 1024 * 1024
              }
              className="flex-1 px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {sending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  {allowRecipientSelection && selectedRecipients.size > 0
                    ? `Send to ${selectedRecipients.size} Recipient${selectedRecipients.size > 1 ? 's' : ''}`
                    : 'Send Email'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
      <ConfirmDialog />
    </div>
  );
}
