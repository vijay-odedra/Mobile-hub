import React, { useState, useEffect } from 'react';

export default function ApkModal({ isOpen, onClose }) {
  const [apkInfo, setApkInfo] = useState(null);

  useEffect(() => {
    if (isOpen) {
      fetch('/api/config/info')
        .then(res => res.json())
        .then(data => setApkInfo(data))
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleOpenFolder = async () => {
    try {
      if (window.electronAPI?.openFolder) {
        await window.electronAPI.openFolder('apk');
      } else {
        await fetch('/api/open-system-folder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderType: 'apk' })
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDownload = () => {
    window.location.href = '/api/apk/download';
  };

  return (
    <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }} onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '560px',
          width: '92%',
          borderRadius: '24px',
          padding: '28px',
          background: '#ffffff',
          boxShadow: '0 25px 60px rgba(0,0,0,0.18)',
          position: 'relative'
        }}
      >
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            background: '#f1f5f9',
            border: 'none',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#64748b',
            fontSize: '1rem'
          }}
        >
          <i className="fas fa-times"></i>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '18px',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.6rem',
              boxShadow: '0 8px 18px rgba(16,185,129,0.3)'
            }}
          >
            <i className="fab fa-android"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#1e1e2d', margin: 0 }}>
              Stockly Mobile App (APK)
            </h2>
            <span style={{ fontSize: '0.8rem', color: '#10b981', fontWeight: 700 }}>
              ● Connected to Centralized Firebase ({apkInfo?.firebaseProjectId || 'stockly-dcbdb'})
            </span>
          </div>
        </div>

        <div style={{ background: '#f8fafc', borderRadius: '16px', padding: '16px', marginBottom: '20px', border: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.86rem' }}>
            <span style={{ color: '#64748b', fontWeight: 600 }}>APK File:</span>
            <strong style={{ color: '#1e1e2d' }}>Stockly.apk {apkInfo?.apkSizeFormatted ? `(${apkInfo.apkSizeFormatted})` : ''}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.86rem' }}>
            <span style={{ color: '#64748b', fontWeight: 600 }}>Package ID:</span>
            <strong style={{ color: '#1e1e2d' }}>com.stockly.app</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
            <span style={{ color: '#64748b', fontWeight: 600 }}>Real-Time Sync:</span>
            <strong style={{ color: '#10b981' }}>Shared Cloud Firestore + Users</strong>
          </div>
          {apkInfo?.apkPath && (
            <div style={{ marginTop: '10px', fontSize: '0.78rem', color: '#475569', wordBreak: 'break-all' }}>
              <strong>Path:</strong> <code>{apkInfo.apkPath}</code>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button
            onClick={handleDownload}
            style={{
              flex: '1 1 200px',
              padding: '12px 18px',
              background: '#10b981',
              color: 'white',
              border: 'none',
              borderRadius: '14px',
              fontWeight: 700,
              fontSize: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: 'pointer'
            }}
          >
            <i className="fas fa-download"></i> Download Stockly.apk
          </button>

          <button
            onClick={handleOpenFolder}
            style={{
              flex: '1 1 180px',
              padding: '12px 18px',
              background: '#f1f5f9',
              color: '#334155',
              border: '1px solid #cbd5e1',
              borderRadius: '14px',
              fontWeight: 700,
              fontSize: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              cursor: 'pointer'
            }}
          >
            <i className="fas fa-folder-open"></i> Open APK Folder
          </button>
        </div>
      </div>
    </div>
  );
}
