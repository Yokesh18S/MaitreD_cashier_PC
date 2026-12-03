import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  Modal,
  StyleSheet,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import {
  LayoutDashboard,
  Building2,
  Users,
  BarChart3,
  Settings,
  Plus,
  Edit2,
  Trash2,
  LogOut,
  X,
} from 'lucide-react-native';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { registerBranchesFromServer } from '../utils/branchUtils';
import { eventBus } from '../services/eventBus';
import { COLORS } from '../utils/theme';
import VoiceWidget from '../components/VoiceWidget';

const ADMIN_TABS = [
  { id: 'dashboard', labelKey: 'dashboard', Icon: LayoutDashboard },
  { id: 'hotels', labelKey: 'hotels', Icon: Building2 },
  { id: 'managers', labelKey: 'managers', Icon: Users },
  { id: 'analytics', labelKey: 'analytics', Icon: BarChart3 },
  { id: 'settings', labelKey: 'settings', Icon: Settings },
];

export default function AdminDashboard() {
  const { user, logout, selectedRestaurant, selectAdminRestaurant } = useAuth();
  const { t, language, setLanguage, supportedLanguages, fontFamily } = useLanguage();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [restaurants, setRestaurants] = useState([]);
  const [managers, setManagers] = useState([]);
  const [reports, setReports] = useState({});

  // Hotel Modal
  const [hotelModal, setHotelModal] = useState(false);
  const [editingHotel, setEditingHotel] = useState(null);
  const [hotelForm, setHotelForm] = useState({ name: '', branch_name: '', address: '', phone: '', gstin: '', fssai: '' });

  // Manager Modal
  const [mgrModal, setMgrModal] = useState(false);
  const [editingMgr, setEditingMgr] = useState(null);
  const [mgrForm, setMgrForm] = useState({ name: '', email: '', password: '', restaurant_id: '' });

  // System Settings
  const [darkMode, setDarkMode] = useState(false);
  const [twoFactor, setTwoFactor] = useState(true);
  const [sessionTimeout, setSessionTimeout] = useState('60');
  const [backupFreq, setBackupFreq] = useState('Daily');

  const loadAdminData = useCallback(async () => {
    try {
      const [rRes, mRes, repRes] = await Promise.all([
        api.get('/restaurants'),
        api.get('/managers'),
        api.get('/reports').catch(() => ({ data: {} })),
      ]);
      const rList = Array.isArray(rRes.data) ? rRes.data : rRes.data?.restaurants || [];
      const mList = Array.isArray(mRes.data) ? mRes.data : mRes.data?.managers || [];
      registerBranchesFromServer(rList);
      setRestaurants(rList);
      setManagers(mList);
      setReports(repRes.data || {});
    } catch (_) {}
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    return eventBus.on('navigate_tab', (tab) => {
      if (ADMIN_TABS.some((x) => x.id === tab)) setActiveTab(tab);
    });
  }, []);

  const saveHotel = async () => {
    try {
      if (editingHotel?.id) {
        await api.patch(`/restaurants/${editingHotel.id}`, hotelForm);
      } else {
        await api.post('/restaurants', hotelForm);
      }
      setHotelModal(false);
      loadAdminData();
    } catch (_) {}
  };

  const deleteHotel = async (id) => {
    try {
      await api.delete(`/restaurants/${id}`);
      loadAdminData();
    } catch (_) {}
  };

  const saveManager = async () => {
    try {
      if (editingMgr?.id) {
        await api.patch(`/managers/${editingMgr.id}`, mgrForm);
      } else {
        await api.post('/managers', mgrForm);
      }
      setMgrModal(false);
      loadAdminData();
    } catch (_) {}
  };

  const deleteManager = async (id) => {
    try {
      await api.delete(`/managers/${id}`);
      loadAdminData();
    } catch (_) {}
  };

  const platformRevenue = Number(reports.platform_revenue || restaurants.reduce((s, r) => s + Number(r.revenue || 0), 0));
  const activeTablesCount = Number(reports.active_tables || restaurants.reduce((s, r) => s + Number(r.tables_count || 0), 0));

  const renderMain = () => {
    if (activeTab === 'hotels') {
      return (
        <View style={{ flex: 1 }}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Hotels & Branches ({restaurants.length})</Text>
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => {
                setEditingHotel(null);
                setHotelForm({ name: '', branch_name: '', address: '', phone: '', gstin: '', fssai: '' });
                setHotelModal(true);
              }}
            >
              <Plus size={16} color="#fff" />
              <Text style={styles.btnTxt}>Add Hotel</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.card}>
            {restaurants.map((r) => (
              <View key={String(r.id)} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowBold}>{r.name} {r.branch_name ? `(${r.branch_name})` : ''}</Text>
                  <Text style={styles.rowSub}>{r.address || '-'} • {r.phone || '-'}</Text>
                </View>
                <TouchableOpacity
                  style={styles.selectPill}
                  onPress={() => selectAdminRestaurant(r)}
                >
                  <Text style={styles.selectPillTxt}>
                    {String(selectedRestaurant?.id) === String(r.id) ? 'Active Scope ✓' : 'Set Active'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setEditingHotel(r);
                    setHotelForm({
                      name: r.name || '',
                      branch_name: r.branch_name || '',
                      address: r.address || '',
                      phone: r.phone || '',
                      gstin: r.gstin || '',
                      fssai: r.fssai || '',
                    });
                    setHotelModal(true);
                  }}
                >
                  <Edit2 size={16} color={COLORS.accent} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteHotel(r.id)}>
                  <Trash2 size={16} color={COLORS.danger} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
      );
    }

    if (activeTab === 'managers') {
      return (
        <View style={{ flex: 1 }}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Hotel Managers ({managers.length})</Text>
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => {
                setEditingMgr(null);
                setMgrForm({ name: '', email: '', password: '', restaurant_id: String(restaurants[0]?.id || '') });
                setMgrModal(true);
              }}
            >
              <Plus size={16} color="#fff" />
              <Text style={styles.btnTxt}>Add Manager</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.card}>
            {managers.map((m) => (
              <View key={String(m.id)} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowBold}>{m.name}</Text>
                  <Text style={styles.rowSub}>{m.email} • Hotel ID: {m.restaurant_id}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    setEditingMgr(m);
                    setMgrForm({
                      name: m.name || '',
                      email: m.email || '',
                      password: '',
                      restaurant_id: String(m.restaurant_id || ''),
                    });
                    setMgrModal(true);
                  }}
                >
                  <Edit2 size={16} color={COLORS.accent} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteManager(m.id)}>
                  <Trash2 size={16} color={COLORS.danger} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
      );
    }

    if (activeTab === 'analytics') {
      const chartData = restaurants.slice(0, 6).map((r) => ({
        label: String(r.name || 'Hotel').slice(0, 10),
        val: Number(r.revenue || 1000),
      }));
      const maxVal = Math.max(100, ...chartData.map((d) => d.val));

      return (
        <ScrollView>
          <View style={styles.card}>
            <Text style={styles.panelTitle}>Hotel Revenue Comparison</Text>
            <Svg width="100%" height={200} viewBox="0 0 560 200">
              {chartData.map((d, idx) => {
                const h = Math.max(10, (d.val / maxVal) * 140);
                const x = 30 + idx * 88;
                return (
                  <React.Fragment key={idx}>
                    <Rect x={x} y={165 - h} width={48} height={h} rx={6} fill={COLORS.accent} />
                    <SvgText x={x + 24} y={185} fontSize="11" fill={COLORS.textMuted} textAnchor="middle">
                      {d.label}
                    </SvgText>
                  </React.Fragment>
                );
              })}
            </Svg>
          </View>

          <View style={[styles.card, { marginTop: 14 }]}>
            <Text style={styles.panelTitle}>Hotel Performance Shares</Text>
            {restaurants.map((r) => {
              const rev = Number(r.revenue || 0);
              const pct = platformRevenue > 0 ? Math.round((rev / platformRevenue) * 100) : 0;
              return (
                <View key={String(r.id)} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text style={styles.rowBold}>{r.name}</Text>
                    <Text style={styles.rowSub}>₹{rev.toFixed(2)} ({pct}%)</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${pct}%` }]} />
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      );
    }

    if (activeTab === 'settings') {
      return (
        <ScrollView style={styles.card}>
          <Text style={styles.panelTitle}>System Settings</Text>
          <Text style={styles.label}>Default Language</Text>
          <Picker selectedValue={language} onValueChange={(v) => setLanguage(v)}>
            {supportedLanguages.map((l) => (
              <Picker.Item key={l.code} label={`${l.nativeLabel} (${l.label})`} value={l.code} />
            ))}
          </Picker>

          <View style={styles.switchRow}>
            <Text style={styles.rowBold}>Dark Mode Theme</Text>
            <Switch value={darkMode} onValueChange={setDarkMode} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.rowBold}>Enforce 2FA for Admins</Text>
            <Switch value={twoFactor} onValueChange={setTwoFactor} />
          </View>

          <Text style={styles.label}>Session Timeout (Minutes)</Text>
          <TextInput style={styles.input} value={sessionTimeout} onChangeText={setSessionTimeout} keyboardType="numeric" />

          <Text style={styles.label}>Backup Frequency</Text>
          <Picker selectedValue={backupFreq} onValueChange={setBackupFreq}>
            <Picker.Item label="Hourly" value="Hourly" />
            <Picker.Item label="Daily" value="Daily" />
            <Picker.Item label="Weekly" value="Weekly" />
          </Picker>
        </ScrollView>
      );
    }

    // Overview Dashboard
    return (
      <ScrollView>
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Total Hotels</Text>
            <Text style={styles.kpiVal}>{restaurants.length}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Active Managers</Text>
            <Text style={[styles.kpiVal, { color: COLORS.accent }]}>{managers.length}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Platform Revenue</Text>
            <Text style={[styles.kpiVal, { color: COLORS.success }]}>₹{platformRevenue.toFixed(2)}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Active Tables</Text>
            <Text style={styles.kpiVal}>{activeTablesCount}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.panelTitle}>Top Hotels</Text>
          {restaurants.map((r) => (
            <View key={String(r.id)} style={styles.listRow}>
              <Text style={styles.rowBold}>{r.name} {r.branch_name ? `(${r.branch_name})` : ''}</Text>
              <Text style={styles.rowSub}>₹{Number(r.revenue || 0).toFixed(2)}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    );
  };

  return (
    <View style={styles.root}>
      <View style={styles.sidebar}>
        <View style={styles.brandBox}>
          <Text style={[styles.brandName, { fontFamily }]}>Super Admin</Text>
          <Text style={styles.brandSub}>{selectedRestaurant?.name || 'All Hotels'}</Text>
        </View>
        <ScrollView style={{ flex: 1 }}>
          {ADMIN_TABS.map(({ id, labelKey, Icon }) => {
            const active = activeTab === id;
            return (
              <TouchableOpacity
                key={id}
                style={[styles.navItem, active && styles.navItemActive]}
                onPress={() => setActiveTab(id)}
              >
                <Icon size={18} color={active ? '#fff' : '#94A3B8'} />
                <Text style={[styles.navText, active && styles.navTextActive, { fontFamily }]}>{t(labelKey)}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <View style={styles.sidebarFooter}>
          <Text style={styles.userEmail} numberOfLines={1}>{user?.email}</Text>
          <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
            <LogOut size={16} color="#fff" />
            <Text style={styles.logoutTxt}>{t('logout')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.main}>
        <View style={styles.topHeader}>
          <Text style={[styles.pageTitle, { fontFamily }]}>
            {t(ADMIN_TABS.find((x) => x.id === activeTab)?.labelKey || 'dashboard')}
          </Text>
        </View>
        <View style={styles.content}>{renderMain()}</View>
      </View>

      {/* Hotel CRUD Modal */}
      <Modal visible={hotelModal} transparent animationType="fade" onRequestClose={() => setHotelModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingHotel ? 'Edit Hotel' : 'Add Hotel'}</Text>
              <TouchableOpacity onPress={() => setHotelModal(false)}><X size={20} color={COLORS.textMuted} /></TouchableOpacity>
            </View>
            {['name', 'branch_name', 'address', 'phone', 'gstin', 'fssai'].map((field) => (
              <View key={field}>
                <Text style={styles.label}>{field.toUpperCase()}</Text>
                <TextInput
                  style={styles.input}
                  value={hotelForm[field]}
                  onChangeText={(v) => setHotelForm({ ...hotelForm, [field]: v })}
                />
              </View>
            ))}
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setHotelModal(false)}><Text>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={saveHotel}><Text style={styles.btnTxt}>Save</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Manager CRUD Modal */}
      <Modal visible={mgrModal} transparent animationType="fade" onRequestClose={() => setMgrModal(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingMgr ? 'Edit Manager' : 'Add Manager'}</Text>
              <TouchableOpacity onPress={() => setMgrModal(false)}><X size={20} color={COLORS.textMuted} /></TouchableOpacity>
            </View>
            <Text style={styles.label}>Name</Text>
            <TextInput style={styles.input} value={mgrForm.name} onChangeText={(v) => setMgrForm({ ...mgrForm, name: v })} />
            <Text style={styles.label}>Email</Text>
            <TextInput style={styles.input} value={mgrForm.email} onChangeText={(v) => setMgrForm({ ...mgrForm, email: v })} />
            <Text style={styles.label}>Password</Text>
            <TextInput style={styles.input} secureTextEntry value={mgrForm.password} onChangeText={(v) => setMgrForm({ ...mgrForm, password: v })} />
            <Text style={styles.label}>Assign Hotel</Text>
            <Picker selectedValue={mgrForm.restaurant_id} onValueChange={(v) => setMgrForm({ ...mgrForm, restaurant_id: String(v) })}>
              {restaurants.map((r) => (
                <Picker.Item key={String(r.id)} label={r.name} value={String(r.id)} />
              ))}
            </Picker>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setMgrModal(false)}><Text>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={saveManager}><Text style={styles.btnTxt}>Save</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <VoiceWidget />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: COLORS.bg },
  sidebar: { width: 235, backgroundColor: COLORS.sidebar, paddingVertical: 16 },
  brandBox: { paddingHorizontal: 18, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: '#1E293B', marginBottom: 10 },
  brandName: { color: '#fff', fontSize: 17, fontWeight: '800' },
  brandSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 11, marginHorizontal: 8, borderRadius: 8 },
  navItemActive: { backgroundColor: COLORS.accent },
  navText: { color: '#CBD5E1', fontSize: 14, fontWeight: '600' },
  navTextActive: { color: '#fff', fontWeight: '700' },
  sidebarFooter: { paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#1E293B' },
  userEmail: { color: '#94A3B8', fontSize: 12, marginBottom: 8 },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#1E293B', paddingVertical: 9, borderRadius: 8 },
  logoutTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  main: { flex: 1 },
  topHeader: { backgroundColor: '#fff', paddingHorizontal: 24, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  pageTitle: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  content: { flex: 1, padding: 20 },
  kpiRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  kpiCard: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  kpiVal: { fontSize: 24, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  panelTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 12 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.accent, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  btnTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceAlt },
  rowBold: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 12, color: COLORS.textMuted },
  selectPill: { backgroundColor: COLORS.accentLight, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  selectPillTxt: { color: COLORS.accent, fontWeight: '700', fontSize: 12 },
  barTrack: { height: 10, backgroundColor: COLORS.surfaceAlt, borderRadius: 5, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: COLORS.accent },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceAlt },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 440, backgroundColor: '#fff', borderRadius: 14, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8, backgroundColor: COLORS.accent },
});
