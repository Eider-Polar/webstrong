import React, { useState, useEffect } from 'react';
import Modal from './Modal';
import clienteAxios from '../config/clienteAxios';
import useAlerta from '../hooks/useAlerta';
import { HiPlus, HiTrash, HiCheck, HiClock } from 'react-icons/hi';

export const DEFAULT_GYM_SCHEDULE = {
  badge: 'Horarios de Atención',
  title: '🕒 Entrena en tu Horario Ideal',
  whatsappNumber: import.meta.env.VITE_WHATSAPP_NUMBER || '573001234567',
  items: [
    { label: 'Lunes a Viernes', hours: '5:00 AM – 10:00 PM' },
    { label: 'Sábados', hours: '6:00 AM – 6:00 PM' },
    { label: 'Domingos y Festivos', hours: '7:00 AM – 1:00 PM' }
  ]
};

const ScheduleEditorModal = ({ isOpen, onClose, initialSchedule, onSaved }) => {
  const { mostrarAlerta } = useAlerta();
  const [badge, setBadge] = useState(DEFAULT_GYM_SCHEDULE.badge);
  const [title, setTitle] = useState(DEFAULT_GYM_SCHEDULE.title);
  const [whatsappNumber, setWhatsappNumber] = useState(DEFAULT_GYM_SCHEDULE.whatsappNumber);
  const [items, setItems] = useState(DEFAULT_GYM_SCHEDULE.items);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const applyData = (src) => {
      setBadge(src?.badge || DEFAULT_GYM_SCHEDULE.badge);
      setTitle(src?.title || DEFAULT_GYM_SCHEDULE.title);
      setWhatsappNumber(
        src?.whatsappNumber || DEFAULT_GYM_SCHEDULE.whatsappNumber
      );
      setItems(
        Array.isArray(src?.items) && src.items.length > 0
          ? src.items.map((it) => ({ label: it.label || '', hours: it.hours || '' }))
          : DEFAULT_GYM_SCHEDULE.items.map((it) => ({ ...it }))
      );
    };

    if (initialSchedule) {
      applyData(initialSchedule);
    } else {
      clienteAxios
        .get('/settings/schedule')
        .then(({ data: res }) => {
          if (res?.success && res?.data) {
            applyData(res.data);
          }
        })
        .catch(() => applyData(DEFAULT_GYM_SCHEDULE));
    }
  }, [isOpen, initialSchedule]);

  const handleItemChange = (idx, field, value) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));
  };

  const handleAddRow = () => {
    setItems((prev) => [...prev, { label: '', hours: '' }]);
  };

  const handleRemoveRow = (idx) => {
    if (items.length <= 1) {
      mostrarAlerta('Debe existir al menos una fila de horario', true);
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanItems = items
      .map((it) => ({
        label: String(it.label || '').trim(),
        hours: String(it.hours || '').trim()
      }))
      .filter((it) => it.label && it.hours);

    if (cleanItems.length === 0) {
      mostrarAlerta('Completa al menos un día y su rango de horas', true);
      return;
    }

    setSaving(true);
    try {
      const { data: res } = await clienteAxios.put('/settings/schedule', {
        badge: badge.trim() || DEFAULT_GYM_SCHEDULE.badge,
        title: title.trim() || DEFAULT_GYM_SCHEDULE.title,
        whatsappNumber: whatsappNumber.replace(/[^0-9]/g, '') || DEFAULT_GYM_SCHEDULE.whatsappNumber,
        items: cleanItems
      });

      if (res?.success && res?.data) {
        mostrarAlerta('Horarios y WhatsApp oficial actualizados exitosamente', false);
        if (onSaved) onSaved(res.data);
        onClose();
      }
    } catch (err) {
      const msg = err.response?.data?.msg || 'Error al guardar los horarios de atención';
      mostrarAlerta(msg, true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="lg"
      title="Editar Horarios y WhatsApp Oficial"
      subtitle="Personaliza los horarios de atención y el número de WhatsApp al que llegan las consultas de planes, membresías y tienda."
      badge="Super Administrador"
      badgeIcon={HiClock}
      badgeColor="indigo"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
            WhatsApp Oficial de Recepción / Ventas (con indicativo de país, ej. 573001234567) *
          </label>
          <input
            type="tel"
            inputMode="numeric"
            placeholder="573001234567"
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value.replace(/[^0-9+]/g, ''))}
            required
            className="w-full px-3.5 py-2.5 bg-emerald-50/60 border border-emerald-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Todos los botones de WhatsApp (Planes, Contacto, Renovación de Membresía y Tienda por defecto) enviarán los mensajes a este número.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Subtítulo Superior
            </label>
            <input
              type="text"
              placeholder="Horarios de Atención"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Título Principal *
            </label>
            <input
              type="text"
              placeholder="🕒 Entrena en tu Horario Ideal"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black uppercase text-slate-700 tracking-wider">
              Días y Franjas Horarias
            </label>
            <button
              type="button"
              onClick={handleAddRow}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <HiPlus className="w-4 h-4" />
              <span>Agregar Horario</span>
            </button>
          </div>

          {items.map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200"
            >
              <div className="sm:col-span-5">
                <input
                  type="text"
                  placeholder="Ej. Lunes a Viernes"
                  value={item.label}
                  onChange={(e) => handleItemChange(idx, 'label', e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div className="sm:col-span-6">
                <input
                  type="text"
                  placeholder="Ej. 5:00 AM – 10:00 PM"
                  value={item.hours}
                  onChange={(e) => handleItemChange(idx, 'hours', e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:border-indigo-600"
                />
              </div>

              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleRemoveRow(idx)}
                  title="Eliminar fila"
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <HiTrash className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
          >
            <HiCheck className="w-4 h-4" />
            <span>{saving ? 'Guardando...' : 'Guardar Horarios'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default ScheduleEditorModal;
