import React, { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import useAlerta from '../hooks/useAlerta';
import clienteAxios from '../config/clienteAxios';
import { DEFAULT_LEGAL_CONFIG, buildLegalDocuments } from '../constants/legalTexts';
import { PageHeader, Modal, ConfirmModal } from '../components';
import {
  HiShieldCheck,
  HiCog,
  HiPencilAlt,
  HiPlus,
  HiTrash,
  HiCheck,
  HiX,
  HiOfficeBuilding,
  HiRefresh
} from 'react-icons/hi';

const DOC_TABS = ['privacy', 'terms', 'cookies', 'notice'];

const LegalCenter = ({ onOpenCookies }) => {
  const { isAdmin, isWorker, role, user } = useAuth();
  const { mostrarAlerta } = useAlerta();

  const currentRole = String(role || user?.role || 'client').toLowerCase();

  const [activeTab, setActiveTab] = useState('privacy');
  const [legalConfig, setLegalConfig] = useState(DEFAULT_LEGAL_CONFIG);
  const [documents, setDocuments] = useState(() => buildLegalDocuments(DEFAULT_LEGAL_CONFIG));
  const [auditLogs, setAuditLogs] = useState([]);
  const [myConsents, setMyConsents] = useState([]);

  // --- Estados de Edición de Documento (Solo Super Admin) ---
  const [isEditingDoc, setIsEditingDoc] = useState(false);
  const [docForm, setDocForm] = useState({
    title: '',
    version: 'v1.0',
    lastUpdated: '',
    sections: []
  });
  const [savingDoc, setSavingDoc] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resettingDoc, setResettingDoc] = useState(false);

  // --- Estados de Edición de Datos del Titular Legal (Solo Super Admin) ---
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [configForm, setConfigForm] = useState(DEFAULT_LEGAL_CONFIG);
  const [savingConfig, setSavingConfig] = useState(false);

  const applyServerLegalPayload = (payload) => {
    if (!payload) return;
    const nextCfg = payload.config ? { ...DEFAULT_LEGAL_CONFIG, ...payload.config } : legalConfig;
    if (payload.config) {
      setLegalConfig(nextCfg);
    }
    if (payload.documents) {
      setDocuments({
        ...buildLegalDocuments(nextCfg),
        ...payload.documents
      });
    }
  };

  useEffect(() => {
    if (currentRole === 'worker') return;

    clienteAxios
      .get('/legal/documents')
      .then(({ data: res }) => {
        if (res?.success && res?.data) {
          applyServerLegalPayload(res.data);
        }
      })
      .catch(() => {});

    clienteAxios
      .get('/legal/my-consents')
      .then(({ data: res }) => {
        if (res?.success && Array.isArray(res.data)) {
          setMyConsents(res.data);
        }
      })
      .catch(() => {});

    if (isAdmin) {
      clienteAxios
        .get('/legal/audit-logs?limit=50')
        .then(({ data: res }) => {
          if (res?.success && res?.data?.rows) {
            setAuditLogs(res.data.rows);
          }
        })
        .catch(() => {});
    }
  }, [isAdmin, currentRole]);

  // Bloquear acceso a trabajadores / staff (solo Cliente y Super Administrador pueden acceder)
  if (currentRole === 'worker' || (isWorker && !isAdmin)) {
    return <Navigate to="/" replace />;
  }

  const tabs = [
    { id: 'privacy', label: '🛡️ Política de Privacidad' },
    { id: 'terms', label: '📜 Términos y Condiciones' },
    { id: 'cookies', label: '🍪 Política de Cookies' },
    { id: 'notice', label: '⚖️ Aviso Legal' },
    ...(isAdmin ? [{ id: 'audit', label: '📋 Logs de Auditoría (Opt-in)' }] : [])
  ];

  const currentDoc = documents[activeTab] || documents.privacy;

  // Iniciar edición del documento actual
  const handleStartEditDoc = () => {
    if (!isAdmin || !DOC_TABS.includes(activeTab)) return;
    setDocForm({
      title: currentDoc.title || '',
      version: currentDoc.version || 'v1.0',
      lastUpdated: currentDoc.lastUpdated || new Date().toISOString().split('T')[0],
      sections: (currentDoc.sections || []).map((s) => ({
        heading: s.heading || '',
        body: s.body || ''
      }))
    });
    setIsEditingDoc(true);
  };

  const handleSectionChange = (idx, field, value) => {
    setDocForm((prev) => ({
      ...prev,
      sections: prev.sections.map((sec, i) => (i === idx ? { ...sec, [field]: value } : sec))
    }));
  };

  const handleAddSection = () => {
    setDocForm((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          heading: `${prev.sections.length + 1}. Nueva Cláusula / Sección`,
          body: ''
        }
      ]
    }));
  };

  const handleRemoveSection = (idx) => {
    if (docForm.sections.length <= 1) {
      mostrarAlerta('El documento debe tener al menos una sección', true);
      return;
    }
    setDocForm((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== idx)
    }));
  };

  const handleSaveDocument = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;

    if (!docForm.title.trim()) {
      mostrarAlerta('El título del documento es obligatorio', true);
      return;
    }

    const validSections = docForm.sections.filter((s) => s.heading.trim() && s.body.trim());
    if (validSections.length === 0) {
      mostrarAlerta('Completa el encabezado y texto de al menos una sección', true);
      return;
    }

    setSavingDoc(true);
    try {
      const { data: res } = await clienteAxios.put(`/legal/documents/${activeTab}`, {
        title: docForm.title.trim(),
        version: docForm.version.trim() || 'v1.0',
        lastUpdated: docForm.lastUpdated || new Date().toISOString().split('T')[0],
        sections: validSections
      });

      if (res?.success && res?.data) {
        applyServerLegalPayload(res.data);
        setIsEditingDoc(false);
        mostrarAlerta('Documento legal actualizado y publicado para todos los usuarios', false);
      }
    } catch (err) {
      const msg = err.response?.data?.msg || 'Error al guardar el documento legal';
      mostrarAlerta(msg, true);
    } finally {
      setSavingDoc(false);
    }
  };

  const handleResetDocument = async () => {
    if (!isAdmin) return;
    setResettingDoc(true);
    try {
      const { data: res } = await clienteAxios.delete(`/legal/documents/${activeTab}/reset`);
      if (res?.success && res?.data) {
        applyServerLegalPayload(res.data);
        setIsEditingDoc(false);
        setResetConfirmOpen(false);
        mostrarAlerta('Documento restaurado a la plantilla base', false);
      }
    } catch (err) {
      const msg = err.response?.data?.msg || 'Error al restaurar documento';
      mostrarAlerta(msg, true);
    } finally {
      setResettingDoc(false);
    }
  };

  const handleOpenConfigModal = () => {
    if (!isAdmin) return;
    setConfigForm({
      companyName: legalConfig.companyName || '',
      tradeName: legalConfig.tradeName || '',
      nit: legalConfig.nit || '',
      email: legalConfig.email || '',
      phone: legalConfig.phone || '',
      address: legalConfig.address || '',
      jurisdiction: legalConfig.jurisdiction || 'República de Colombia'
    });
    setIsConfigModalOpen(true);
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;

    if (!configForm.companyName.trim()) {
      mostrarAlerta('La Razón Social / Nombre del Titular Legal es obligatoria', true);
      return;
    }

    setSavingConfig(true);
    try {
      const { data: res } = await clienteAxios.put('/legal/config', configForm);
      if (res?.success && res?.data) {
        applyServerLegalPayload(res.data);
        setIsConfigModalOpen(false);
        mostrarAlerta('Datos del titular legal actualizados en toda la plataforma', false);
      }
    } catch (err) {
      const msg = err.response?.data?.msg || 'Error al actualizar los datos legales';
      mostrarAlerta(msg, true);
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro Legal, Privacidad y Transparencia"
        subtitle={`Titular Legal: ${legalConfig.companyName}${legalConfig.nit ? ` • NIT: ${legalConfig.nit}` : ''} • Contacto Legal: ${legalConfig.email}`}
        badge="Habeas Data & Cumplimiento Legal"
        badgeIcon={HiShieldCheck}
        badgeColor="indigo"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={handleOpenConfigModal}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-2 cursor-pointer transition-all shadow-sm"
              >
                <HiOfficeBuilding className="w-4 h-4" />
                <span>Editar Datos del Titular</span>
              </button>
            )}

            {onOpenCookies && (
              <button
                type="button"
                onClick={onOpenCookies}
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-2 cursor-pointer transition-all"
              >
                <HiCog className="w-4 h-4" />
                <span>Preferencias de Cookies</span>
              </button>
            )}
          </div>
        }
      />

      {/* Selector de Documentos */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setIsEditingDoc(false);
            }}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === tab.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'audit' && isAdmin ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-xs space-y-4">
          <div>
            <h3 className="text-lg font-black text-slate-900">
              Registro de Auditoría Legal de Consentimientos (user_consent_logs)
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Respaldo probatorio con fecha, hora exacta, versión aceptada y dirección IP de cada usuario.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black uppercase text-slate-400">
                  <th className="py-3 px-4">Usuario / Correo</th>
                  <th className="py-3 px-4">Documento</th>
                  <th className="py-3 px-4">Tipo Consentimiento</th>
                  <th className="py-3 px-4">Versión</th>
                  <th className="py-3 px-4">IP</th>
                  <th className="py-3 px-4">Fecha y Hora</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No hay registros de auditoría disponibles.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {log.user?.full_name || log.user_email || 'Visitante Web'}
                        {log.user_email && (
                          <span className="block text-[11px] font-normal text-slate-500">
                            {log.user_email}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{log.document_id || 'N/A'}</td>
                      <td className="py-3 px-4">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                          {log.consent_type}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        T&C {log.terms_version} / Priv {log.privacy_version}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">{log.ip_address || 'Local'}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {new Date(log.accepted_at).toLocaleString('es-CO')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : isEditingDoc && isAdmin ? (
        /* ================= MODO EDICIÓN DE DOCUMENTO LEGAL (SOLO SUPER ADMIN) ================= */
        <form
          onSubmit={handleSaveDocument}
          className="bg-white border-2 border-indigo-500 rounded-3xl p-6 md:p-8 shadow-md space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600">
                Modo Edición • Super Administrador
              </span>
              <h3 className="text-lg font-black text-slate-900 mt-0.5">
                Editando: {currentDoc.title}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              {currentDoc.isCustom && (
                <button
                  type="button"
                  onClick={() => setResetConfirmOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <HiRefresh className="w-4 h-4" />
                  <span>Restaurar Plantilla Base</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsEditingDoc(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <HiX className="w-4 h-4" />
                <span>Cancelar</span>
              </button>

              <button
                type="submit"
                disabled={savingDoc}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50 transition-colors"
              >
                <HiCheck className="w-4 h-4" />
                <span>{savingDoc ? 'Publicando...' : 'Guardar y Publicar'}</span>
              </button>
            </div>
          </div>

          {/* Metadatos del Documento */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-6">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Título del Documento *
              </label>
              <input
                type="text"
                value={docForm.title}
                onChange={(e) => setDocForm((p) => ({ ...p, title: e.target.value }))}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Versión Vigente *
              </label>
              <input
                type="text"
                placeholder="ej. v1.1"
                value={docForm.version}
                onChange={(e) => setDocForm((p) => ({ ...p, version: e.target.value }))}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Última Actualización
              </label>
              <input
                type="date"
                value={docForm.lastUpdated}
                onChange={(e) => setDocForm((p) => ({ ...p, lastUpdated: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>
          </div>

          {/* Editor de Secciones / Cláusulas */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black uppercase text-slate-700 tracking-wider">
                Secciones y Cláusulas del Documento ({docForm.sections.length})
              </label>
              <button
                type="button"
                onClick={handleAddSection}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <HiPlus className="w-4 h-4" />
                <span>Agregar Sección</span>
              </button>
            </div>

            {docForm.sections.map((sec, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    placeholder="Encabezado de la cláusula (ej. 1. Responsable del Tratamiento)"
                    value={sec.heading}
                    onChange={(e) => handleSectionChange(idx, 'heading', e.target.value)}
                    required
                    className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-black text-slate-900 focus:outline-none focus:border-indigo-600"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveSection(idx)}
                    title="Eliminar esta sección"
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <HiTrash className="w-4 h-4" />
                  </button>
                </div>

                <textarea
                  rows={5}
                  placeholder="Redacta el contenido legal de esta sección..."
                  value={sec.body}
                  onChange={(e) => handleSectionChange(idx, 'body', e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed focus:outline-none focus:border-indigo-600 resize-y"
                />
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditingDoc(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingDoc}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer shadow-sm disabled:opacity-50"
            >
              {savingDoc ? 'Guardando...' : 'Guardar y Publicar Documento'}
            </button>
          </div>
        </form>
      ) : (
        /* ================= MODO LECTURA (CLIENTES Y SUPER ADMIN) ================= */
        <div className="bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-xl font-black text-slate-900">{currentDoc.title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Última actualización: {currentDoc.lastUpdated}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-black">
                Versión Vigente {currentDoc.version}
              </span>

              {isAdmin && DOC_TABS.includes(activeTab) && (
                <button
                  type="button"
                  onClick={handleStartEditDoc}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
                >
                  <HiPencilAlt className="w-4 h-4" />
                  <span>Editar Documento</span>
                </button>
              )}
            </div>
          </div>

          <div className="space-y-5">
            {(currentDoc.sections || []).map((sec, idx) => (
              <div key={idx} className="space-y-1.5">
                <h4 className="text-sm font-black text-indigo-950">{sec.heading}</h4>
                <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                  {sec.body}
                </p>
              </div>
            ))}
          </div>

          {myConsents.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              <p className="font-black">✓ Tu constancia de aceptación legal registrada</p>
              <p className="mt-0.5">
                Aceptaste expresamente la versión <strong>{myConsents[0].terms_version}</strong> el{' '}
                <strong>{new Date(myConsents[0].accepted_at).toLocaleString('es-CO')}</strong>.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ================= MODAL: EDITAR DATOS DEL TITULAR LEGAL (SOLO SUPER ADMIN) ================= */}
      <Modal
        isOpen={isConfigModalOpen}
        onClose={() => setIsConfigModalOpen(false)}
        maxWidth="lg"
        title="Datos del Titular Legal del Gimnasio"
        subtitle="Estos datos aparecen en el encabezado/pie legal de la Landing Page, Login y documentos legales."
        badge="Super Administrador"
        badgeColor="indigo"
      >
        <form onSubmit={handleSaveConfig} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Razón Social / Titular Legal *
              </label>
              <input
                type="text"
                placeholder="Ej. STRONG GYM S.A.S."
                value={configForm.companyName}
                onChange={(e) => setConfigForm((p) => ({ ...p, companyName: e.target.value }))}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Nombre Comercial
              </label>
              <input
                type="text"
                placeholder="Ej. STRONG GYM"
                value={configForm.tradeName}
                onChange={(e) => setConfigForm((p) => ({ ...p, tradeName: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                NIT / Identificación Fiscal
              </label>
              <input
                type="text"
                placeholder="Ej. 901.000.000-1"
                value={configForm.nit}
                onChange={(e) => setConfigForm((p) => ({ ...p, nit: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Correo Legal / Habeas Data *
              </label>
              <input
                type="email"
                placeholder="legal@stronggym.com"
                value={configForm.email}
                onChange={(e) => setConfigForm((p) => ({ ...p, email: e.target.value }))}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Teléfono / WhatsApp Oficial
              </label>
              <input
                type="text"
                placeholder="+57 300 123 4567"
                value={configForm.phone}
                onChange={(e) => setConfigForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Jurisdicción Aplicable
              </label>
              <input
                type="text"
                placeholder="República de Colombia"
                value={configForm.jurisdiction}
                onChange={(e) => setConfigForm((p) => ({ ...p, jurisdiction: e.target.value }))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Dirección / Domicilio Principal
            </label>
            <input
              type="text"
              placeholder="Ej. Calle 10 #20-30, Sede Principal"
              value={configForm.address}
              onChange={(e) => setConfigForm((p) => ({ ...p, address: e.target.value }))}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsConfigModalOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingConfig}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer shadow-sm disabled:opacity-50"
            >
              {savingConfig ? 'Guardando...' : 'Guardar Datos del Titular'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ================= CONFIRM MODAL: RESTAURAR PLANTILLA ================= */}
      <ConfirmModal
        isOpen={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDocument}
        title="¿Restaurar plantilla base?"
        message="Se descartarán las ediciones manuales de este documento y volverá al texto legal base generado con los datos del titular."
        confirmText="Restaurar"
        type="warning"
        loading={resettingDoc}
      />
    </div>
  );
};

export default LegalCenter;
