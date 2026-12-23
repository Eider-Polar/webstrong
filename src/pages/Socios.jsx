import React, { useState, useEffect } from 'react';
import useAuth from '../hooks/useAuth';
import useMembership from '../hooks/useMembership';
import useAlerta from '../hooks/useAlerta';
import { useNavigate } from 'react-router-dom';
import clienteAxios from '../config/clienteAxios';
import {
  PageHeader,
  SearchFilterBar,
  Modal,
  ConfirmModal,
  EmptyState,
  LoadingState,
  StatusBadge,
  UserAvatar
} from '../components';
import {
  HiUserGroup,
  HiUserAdd,
  HiClipboardList,
  HiHeart,
  HiShieldCheck,
  HiCreditCard,
  HiEye,
  HiEyeOff
} from 'react-icons/hi';

const Socios = () => {
  const { clients, loading, isWorker, isAdmin, fetchClients, createClient } = useAuth();
  const { plans, fetchPlans, assignSubscription } = useMembership();
  const { mostrarAlerta } = useAlerta();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'active' | 'inactive'

  // Modal para crear nuevo socio desde Administración
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createForm, setCreateForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    document_id: '',
    password: '',
    plan_id: '',
    start_date: new Date().toISOString().split('T')[0]
  });

  // Confirm modal para activar / desactivar socio
  const [confirmToggle, setConfirmToggle] = useState({
    isOpen: false,
    clientId: null,
    clientName: '',
    currentStatus: true,
    hasActiveSubscription: false,
    accountIsActive: true
  });
  const [activatePlanId, setActivatePlanId] = useState('');
  const [activateStartDate, setActivateStartDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    fetchClients();
    if (isAdmin) {
      fetchPlans(true);
    }
  }, [fetchClients, fetchPlans, isAdmin]);

  const handleOpenCreateModal = () => {
    setCreateForm({
      full_name: '',
      email: '',
      phone: '',
      document_id: '',
      password: '',
      plan_id: '',
      start_date: new Date().toISOString().split('T')[0]
    });
    setShowCreatePassword(false);
    setIsCreateModalOpen(true);
  };

  const handleCreateClientSubmit = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;

    if (!createForm.full_name.trim() || !createForm.email.trim()) {
      mostrarAlerta('El nombre completo y el correo electrónico son obligatorios', true);
      return;
    }

    setSubmittingCreate(true);
    try {
      const createdUser = await createClient({
        full_name: createForm.full_name,
        email: createForm.email,
        phone: createForm.phone,
        document_id: createForm.document_id,
        password: createForm.password
      });

      if (createForm.plan_id && createdUser?.id) {
        await assignSubscription(createdUser.id, createForm.plan_id, createForm.start_date);
        await fetchClients();
      } else {
        mostrarAlerta(
          `Socio "${createForm.full_name.trim()}" registrado con éxito (${createdUser?.document_id || 'Activo'})`,
          false
        );
      }

      setIsCreateModalOpen(false);
    } catch {
      // Error ya mostrado en AuthContext / MembershipContext
    } finally {
      setSubmittingCreate(false);
    }
  };

  // Si es Trabajador/Entrenador: SOLO puede ver socios con membresía activa
  const eligibleClients = (clients || []).filter((c) => {
    if (isWorker) {
      return c.active !== false;
    }
    return true;
  });

  const filteredClients = eligibleClients.filter((c) => {
    if (!isWorker) {
      if (filterStatus === 'active' && !c.active) return false;
      if (filterStatus === 'inactive' && c.active) return false;
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    const name = (c.name || c.full_name || '').toLowerCase();
    const doc = (c.document_id || '').toLowerCase();
    const email = (c.email || '').toLowerCase();
    const phone = (c.phone || '').toLowerCase();

    return name.includes(q) || doc.includes(q) || email.includes(q) || phone.includes(q);
  });

  const handleOpenToggleModal = (clientObj) => {
    const isCurrentlyActive = clientObj.active !== false;
    const defaultPlan = plans && plans.length > 0 ? plans[0].id.toString() : '';
    setActivatePlanId(defaultPlan);
    setActivateStartDate(new Date().toISOString().split('T')[0]);
    setConfirmToggle({
      isOpen: true,
      clientId: clientObj.id,
      clientName: clientObj.name || clientObj.full_name || 'el socio',
      currentStatus: isCurrentlyActive,
      hasActiveSubscription: Boolean(clientObj.hasActiveSubscription),
      accountIsActive: clientObj.is_active !== false
    });
  };

  const handleToggleActiveSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!isAdmin || !confirmToggle.clientId) return;

    // Si estamos activando un socio que NO tiene membresía activa, exigir selección de plan
    const needsMembershipToActivate =
      !confirmToggle.currentStatus && !confirmToggle.hasActiveSubscription;

    if (needsMembershipToActivate && !activatePlanId) {
      mostrarAlerta('Selecciona un plan de membresía para activar al socio', true);
      return;
    }

    setToggling(true);
    try {
      const newStatus = !confirmToggle.currentStatus;

      if (!newStatus) {
        // Desactivar / suspender acceso del socio
        await clienteAxios.put(`/users/${confirmToggle.clientId}`, { is_active: false });
        mostrarAlerta(`Acceso de "${confirmToggle.clientName}" desactivado con éxito`, false);
      } else if (needsMembershipToActivate) {
        // Activar cuenta + asignar membresía para que quede realmente Activo
        if (!confirmToggle.accountIsActive) {
          await clienteAxios.put(`/users/${confirmToggle.clientId}`, { is_active: true });
        }
        await assignSubscription(confirmToggle.clientId, activatePlanId, activateStartDate);
      } else {
        // Ya tenía membresía vigente pero su cuenta estaba suspendida -> reactivar cuenta
        await clienteAxios.put(`/users/${confirmToggle.clientId}`, { is_active: true });
        mostrarAlerta(`Socio "${confirmToggle.clientName}" reactivado con éxito`, false);
      }

      setConfirmToggle({
        isOpen: false,
        clientId: null,
        clientName: '',
        currentStatus: true,
        hasActiveSubscription: false,
        accountIsActive: true
      });
      await fetchClients();
    } catch (err) {
      const msg = err.response?.data?.msg || err.message || 'Error al cambiar estado del socio';
      mostrarAlerta(msg, true);
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Page Header con componente universal */}
      <PageHeader
        title="Gestión de Socios STRONG GYM"
        subtitle={
          isWorker
            ? 'Vista de Entrenador: Acceso a socios activos para prescripción de rutinas y fichas antropométricas.'
            : 'Administra cuentas, membresías activas y expedientes de todos los socios del gimnasio.'
        }
        badge={isWorker ? 'Padrón de Alumnos Activos' : 'Directorio General'}
        badgeIcon={HiUserGroup}
        badgeColor={isWorker ? 'emerald' : 'indigo'}
        actions={
          isAdmin && (
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-5 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-black text-xs shadow-md flex items-center gap-2 cursor-pointer transition-all"
            >
              <HiUserAdd className="w-4 h-4" />
              <span>Registrar Nuevo Socio</span>
            </button>
          )
        }
      />

      {/* Banner Informativo si es Entrenador */}
      {isWorker && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex items-center gap-3 text-xs text-emerald-950 shadow-xs">
          <HiShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>
            <strong>Filtro de seguridad:</strong> Como entrenador, tienes acceso exclusivo a los socios activos con derecho a entrenamiento y toma de medidas antropométricas.
          </span>
        </div>
      )}

      {/* 2. Barra de Búsqueda y Filtros con SearchFilterBar */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Buscar por nombre, documento o teléfono..."
        extraControls={
          isAdmin && (
            <div className="flex gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setFilterStatus('all')}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterStatus === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                Todos ({clients?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('active')}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterStatus === 'active'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                Activos
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('inactive')}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filterStatus === 'inactive'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                Inactivos
              </button>
            </div>
          )
        }
      />

      {/* 3. Tabla de Socios */}
      <div className="bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-xs">
        {loading ? (
          <LoadingState message="Cargando padrón de socios..." color="indigo" />
        ) : filteredClients.length === 0 ? (
          <EmptyState
            icon="👥"
            title="No se encontraron socios"
            description="No hay socios que coincidan con la búsqueda o el filtro seleccionado."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 text-xs font-black uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-4">Socio</th>
                  <th className="px-5 py-4">DNI / Documento</th>
                  <th className="px-5 py-4">Teléfono</th>
                  <th className="px-5 py-4">Membresía</th>
                  <th className="px-5 py-4">Estado</th>
                  <th className="px-5 py-4 text-right">Acciones de Staff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClients.map((c) => {
                  const isActive = c.active !== false;

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Socio Avatar + Nombre */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={c.name || c.full_name}
                            role="client"
                            size="md"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{c.name || c.full_name}</div>
                            <div className="text-[11px] text-slate-400">{c.email}</div>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 font-mono text-xs text-slate-600">
                        {c.document_id || 'Sin documento'}
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-600">
                        {c.phone || 'Sin registrar'}
                      </td>

                      {/* Membresía info */}
                      <td className="px-5 py-4 text-xs">
                        <div>
                          <span className="font-bold text-slate-800">
                            {c.planName || c.subscription?.plan?.name || 'Sin Plan'}
                          </span>
                          {(c.expirationDate || c.expiration_date) && (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Vence: {c.expirationDate || c.expiration_date}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Estado con StatusBadge */}
                      <td className="px-5 py-4 text-xs">
                        {isActive ? (
                          <StatusBadge status="ACTIVE" label="Activo" />
                        ) : c.is_active === false ? (
                          <StatusBadge status="PAUSED" label="Suspendido" />
                        ) : (
                          <StatusBadge status="inactivo" label="Sin Membresía" />
                        )}
                      </td>

                      {/* Acciones */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {/* Botón Membresía / Renovar */}
                          <button
                            type="button"
                            onClick={() => navigate(`/membresias?clientId=${c.id}&tab=clients`)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                            title="Asignar o renovar membresía"
                          >
                            <HiCreditCard className="w-3.5 h-3.5" />
                            <span>Membresía</span>
                          </button>

                          {/* Botón Asignar Rutina */}
                          <button
                            type="button"
                            onClick={() => navigate(`/rutinas?clientId=${c.id}&tab=view`)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                            title="Ver o editar rutina"
                          >
                            <HiClipboardList className="w-3.5 h-3.5" />
                            <span>Rutina</span>
                          </button>

                          {/* Botón Ficha Antropométrica */}
                          <button
                            type="button"
                            onClick={() => navigate(`/rutinas?clientId=${c.id}&tab=anthropometric`)}
                            className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                            title="Ver y registrar ficha médica y medidas"
                          >
                            <HiHeart className="w-3.5 h-3.5" />
                            <span>Ficha Antropométrica</span>
                          </button>

                          {/* Botón Activar / Desactivar (Solo Admin) */}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleOpenToggleModal(c)}
                              className={`px-3 py-1.5 rounded-lg font-bold text-xs cursor-pointer transition-colors ${
                                isActive
                                  ? 'bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              {isActive ? 'Desactivar' : 'Activar'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Modal Registrar Nuevo Socio (Solo Super Administrador) */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => !submittingCreate && setIsCreateModalOpen(false)}
        maxWidth="lg"
        title="Registrar Nuevo Socio en Recepción"
        subtitle="Crea la ficha del socio para llevar su membresía, control de acceso y medidas sin que tenga que registrarse por su cuenta."
        badge="Alta Directa por Administración"
        badgeColor="indigo"
      >
        <form onSubmit={handleCreateClientSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Nombre Completo *
              </label>
              <input
                type="text"
                placeholder="Ej. Carlos Andrés Gómez"
                value={createForm.full_name}
                onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Correo Electrónico *
              </label>
              <input
                type="email"
                placeholder="socio@correo.com"
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                required
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Teléfono / WhatsApp (Opcional)
              </label>
              <input
                type="tel"
                placeholder="Ej. 3001234567"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Cédula / Documento (Opcional)
              </label>
              <input
                type="text"
                placeholder="Dejar vacío para código automático SG-..."
                value={createForm.document_id}
                onChange={(e) => setCreateForm({ ...createForm, document_id: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2 leading-relaxed">
            💡 <strong>Sobre la cédula:</strong> Si la persona prefiere no darla, déjala en blanco y el sistema le asignará un código único (ej. <span className="font-mono font-bold">SG-482910</span>). Su <strong>ficha antropométrica</strong>, rutina y membresía funcionarán exactamente igual.
          </p>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              Contraseña Inicial (Opcional)
            </label>
            <div className="relative">
              <input
                type={showCreatePassword ? 'text' : 'password'}
                placeholder="Si se deja vacía, se usará su cédula o código SG-... (no pide PIN)"
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
              />
              <button
                type="button"
                onClick={() => setShowCreatePassword(!showCreatePassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showCreatePassword ? <HiEyeOff className="w-4 h-4" /> : <HiEye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Asignación opcional de Plan de Membresía en un solo paso */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-black text-indigo-700 uppercase">
                💳 Activar Plan de Membresía Ahora (Opcional)
              </label>
              {createForm.plan_id && (
                <button
                  type="button"
                  onClick={() => setCreateForm({ ...createForm, plan_id: '' })}
                  className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Quitar selección
                </button>
              )}
            </div>

            {(!plans || plans.length === 0) ? (
              <p className="text-xs text-slate-400 italic">
                No hay planes creados todavía. Se registrará el socio y podrás asignarle un plan luego en Planes y Membresías.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                  {plans.map((p) => {
                    const isSelected = createForm.plan_id === p.id.toString();
                    return (
                      <div
                        key={p.id}
                        onClick={() =>
                          setCreateForm({
                            ...createForm,
                            plan_id: isSelected ? '' : p.id.toString()
                          })
                        }
                        className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <p className="text-xs font-black truncate">{p.name}</p>
                        <p
                          className={`text-sm font-black mt-0.5 ${
                            isSelected ? 'text-white' : 'text-emerald-600'
                          }`}
                        >
                          ${(p.price || 0).toLocaleString('es-CO')} COP
                        </p>
                        <p
                          className={`text-[10px] font-bold ${
                            isSelected ? 'text-indigo-100' : 'text-slate-400'
                          }`}
                        >
                          Vigencia: {p.durationDays} {p.durationDays === 1 ? 'día' : 'días'}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {createForm.plan_id && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                      Fecha de Inicio de la Membresía
                    </label>
                    <input
                      type="date"
                      value={createForm.start_date}
                      onChange={(e) => setCreateForm({ ...createForm, start_date: e.target.value })}
                      required
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-indigo-600"
                    />
                  </div>
                )}
              </>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(false)}
              disabled={submittingCreate}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submittingCreate}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-colors cursor-pointer shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {submittingCreate
                ? 'Registrando...'
                : createForm.plan_id
                ? 'Crear Socio y Activar Membresía'
                : 'Registrar Socio'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 5. Modal para Activar (con asignación de plan si no tiene membresía) o Desactivar Socio */}
      {confirmToggle.isOpen && !confirmToggle.currentStatus && !confirmToggle.hasActiveSubscription ? (
        <Modal
          isOpen={confirmToggle.isOpen}
          onClose={() =>
            setConfirmToggle({
              isOpen: false,
              clientId: null,
              clientName: '',
              currentStatus: true,
              hasActiveSubscription: false,
              accountIsActive: true
            })
          }
          maxWidth="md"
          title={`Activar Socio: ${confirmToggle.clientName}`}
          subtitle="Para que el socio pase a estado Activo, selecciona el plan de membresía que va a iniciar."
          badge="Activación de Socio"
          badgeColor="emerald"
        >
          {plans.length === 0 ? (
            <div className="space-y-4 text-center py-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Aún no hay planes de membresía creados en el gimnasio. Crea primero un plan (ej. Mensualidad) para poder activar socios.
              </p>
              <button
                type="button"
                onClick={() => navigate('/membresias')}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer"
              >
                Ir a Crear Planes de Membresía
              </button>
            </div>
          ) : (
            <form onSubmit={handleToggleActiveSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                  Selecciona el Plan a Activar *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                  {plans.map((p) => {
                    const selected = activatePlanId === p.id.toString();
                    return (
                      <div
                        key={p.id}
                        onClick={() => setActivatePlanId(p.id.toString())}
                        className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                          selected
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        <p className="text-xs font-black truncate">{p.name}</p>
                        <p className={`text-sm font-black mt-0.5 ${selected ? 'text-white' : 'text-emerald-600'}`}>
                          ${(p.price || 0).toLocaleString('es-CO')} COP
                        </p>
                        <p className={`text-[10px] font-bold ${selected ? 'text-emerald-100' : 'text-slate-400'}`}>
                          Vigencia: {p.durationDays} {p.durationDays === 1 ? 'día' : 'días'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Fecha de Inicio
                </label>
                <input
                  type="date"
                  value={activateStartDate}
                  onChange={(e) => setActivateStartDate(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setConfirmToggle({
                      isOpen: false,
                      clientId: null,
                      clientName: '',
                      currentStatus: true,
                      hasActiveSubscription: false,
                      accountIsActive: true
                    })
                  }
                  disabled={toggling}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={toggling || !activatePlanId}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer shadow-sm disabled:opacity-50"
                >
                  {toggling ? 'Activando...' : 'Confirmar y Activar Socio'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      ) : (
        <ConfirmModal
          isOpen={confirmToggle.isOpen}
          onClose={() =>
            setConfirmToggle({
              isOpen: false,
              clientId: null,
              clientName: '',
              currentStatus: true,
              hasActiveSubscription: false,
              accountIsActive: true
            })
          }
          onConfirm={handleToggleActiveSubmit}
          title={confirmToggle.currentStatus ? '¿Desactivar acceso al socio?' : '¿Reactivar acceso al socio?'}
          message={
            confirmToggle.currentStatus
              ? `¿Deseas suspender el acceso de "${confirmToggle.clientName}"? No podrá ingresar al gimnasio ni iniciar sesión hasta que lo reactives.`
              : `¿Deseas reactivar el acceso de "${confirmToggle.clientName}"? Su membresía vigente volverá a quedar habilitada.`
          }
          confirmText={confirmToggle.currentStatus ? 'Desactivar' : 'Reactivar Socio'}
          type={confirmToggle.currentStatus ? 'danger' : 'success'}
          loading={toggling}
        />
      )}
    </div>
  );
};

export default Socios;
