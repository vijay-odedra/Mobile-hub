import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

export default function Customers() {
  const { customers, saveCustomer, deleteCustomer, firebaseStatus, setActivePage } = useApp();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [formData, setFormData] = useState({ name: '', phone: '', email: '', address: '', notes: '' });

  const filtered = (customers || []).filter(c =>
    (c.name && c.name.toLowerCase().includes(search.toLowerCase())) ||
    (c.phone && c.phone.toLowerCase().includes(search.toLowerCase())) ||
    (c.email && c.email.toLowerCase().includes(search.toLowerCase()))
  );

  const openAdd = () => {
    setEditingCustomer(null);
    setFormData({ name: '', phone: '', email: '', address: '', notes: '' });
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditingCustomer(c);
    setFormData({
      name: c.name || '',
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
      notes: c.notes || ''
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await saveCustomer(formData, editingCustomer ? editingCustomer.id : null);
    if (res) {
      setModalOpen(false);
    }
  };

  return (
    <div>
      <div className="page-title-row">
        <div>
          <h1 className="page-title">
            <i className="fas fa-address-book" style={{ color: '#6d54fe', fontSize: '1.5rem' }}></i> Customers
          </h1>
          <p className="page-subtitle">
            Centralized customer directory synced live via Firebase ({firebaseStatus?.projectId || 'stockly-dcbdb'})
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn-secondary" onClick={() => setActivePage('billing')}>
            <i className="fas fa-receipt"></i> New Bill
          </button>
          <button className="btn-primary" onClick={openAdd}>
            <i className="fas fa-user-plus"></i> Add Customer
          </button>
        </div>
      </div>

      <div className="page-card-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
          <div className="search-bar-custom" style={{ marginBottom: 0, width: '360px', maxWidth: '100%' }}>
            <i className="fas fa-search"></i>
            <input
              type="text"
              placeholder="Search customer name, phone, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <span className="count-badge">{filtered.length} Customers Synced</span>
        </div>

        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '50px 20px', color: '#8c8fa7' }}>
            <i className="fas fa-users" style={{ fontSize: '2.5rem', color: '#cbd5e1', marginBottom: '10px', display: 'block' }}></i>
            <strong style={{ fontSize: '1.05rem', color: '#1e1e2d' }}>No Customers Found</strong>
            <p style={{ fontSize: '0.85rem', marginTop: '4px' }}>
              Click &ldquo;Add Customer&rdquo; or generate a bill to sync customers across EXE and APK.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="cart-table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th>Customer Name</th>
                  <th>Phone</th>
                  <th>Email / Address</th>
                  <th style={{ textAlign: 'center' }}>Orders</th>
                  <th style={{ textAlign: 'right' }}>Total Spent</th>
                  <th>Last Payment</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(c => (
                  <tr key={c.id}>
                    <td>
                      <strong style={{ color: '#1e1e2d' }}>{c.name}</strong>
                      {c.sourcePlatform && (
                        <div style={{ fontSize: '0.7rem', color: '#6d54fe', fontWeight: 700 }}>
                          {c.sourcePlatform}
                        </div>
                      )}
                    </td>
                    <td>{c.phone || 'N/A'}</td>
                    <td style={{ fontSize: '0.82rem', color: '#64748b' }}>
                      {c.email || c.address || '—'}
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 700 }}>{c.totalOrders || 0}</td>
                    <td style={{ textAlign: 'right', fontWeight: 800, color: '#6d54fe' }}>
                      ₹ {Number(c.totalSpent || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td>
                      <span style={{ background: '#ecfdf5', color: '#047857', padding: '3px 10px', borderRadius: '16px', fontSize: '0.75rem', fontWeight: 700 }}>
                        {c.lastPaymentMethod || 'Cash'}
                      </span>
                    </td>
                    <td>
                      <div className="action-cell" style={{ justifyContent: 'flex-end', display: 'flex', gap: '6px' }}>
                        <button className="btn-view-sm" title="Edit Customer" onClick={() => openEdit(c)}>
                          <i className="fas fa-edit"></i>
                        </button>
                        <button className="btn-delete-sm" title="Delete Customer" onClick={() => deleteCustomer(c.id)}>
                          <i className="fas fa-trash-alt"></i>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <h3 style={{ margin: 0, fontWeight: 800, color: '#1e1e2d' }}>
                {editingCustomer ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <button onClick={() => setModalOpen(false)} style={{ border: 'none', background: '#f1f5f9', width: '32px', height: '32px', borderRadius: '50%', cursor: 'pointer' }}>
                <i className="fas fa-times"></i>
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Customer Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Full Name"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Mobile Number</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="10-digit phone number"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="customer@example.com"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Address / Notes</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="City / Address"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #e2e8f0', boxSizing: 'border-box' }}
                />
              </div>
              <button type="submit" className="btn-primary" style={{ justifyContent: 'center', marginTop: '8px' }}>
                <i className="fas fa-cloud-upload-alt"></i> Save &amp; Sync to Firebase
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
