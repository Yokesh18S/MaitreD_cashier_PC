import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import {
  LayoutDashboard,
  UtensilsCrossed,
  PartyPopper,
  ChefHat,
  Grid,
  Package,
  Scale,
  CreditCard,
  BarChart3,
  Settings,
  LogOut,
} from 'lucide-react-native';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { api } from '../services/api';
import { getBusinessDate } from '../services/billCounter';
import { eventBus } from '../services/eventBus';
import {
  getOrderTotal,
  aggregateItemWiseSales,
  extractOrdersList,
  mergeOrdersWithFallback,
} from '../utils/reportUtils';
import { COLORS } from '../utils/theme';

import MenuManagement from '../components/manager/MenuManagement';
import CateringManagement from '../components/manager/CateringManagement';
import OrdersManagement from '../components/manager/OrdersManagement';
import TableManagement from '../components/manager/TableManagement';
import InventoryManagement from '../components/manager/InventoryManagement';
import ConsumptionReports from '../components/manager/ConsumptionReports';
import PaymentsManagement from '../components/manager/PaymentsManagement';
import ReportsManagement from '../components/manager/ReportsManagement';
import SettingsManagement from '../components/manager/SettingsManagement';
import VoiceWidget from '../components/VoiceWidget';

const NAV_ITEMS = [
  { id: 'dashboard', labelKey: 'dashboard', Icon: LayoutDashboard },
  { id: 'menu', labelKey: 'menuManagement', Icon: UtensilsCrossed },
  { id: 'catering', labelKey: 'cateringMenu', Icon: PartyPopper },
  { id: 'orders', labelKey: 'liveOrders', Icon: ChefHat },
  { id: 'tables', labelKey: 'tablesQr', Icon: Grid },
  { id: 'inventory', labelKey: 'inventory', Icon: Package },
  { id: 'consumption', labelKey: 'consumption', Icon: Scale },
  { id: 'payments', labelKey: 'payments', Icon: CreditCard },
  { id: 'reports', labelKey: 'reports', Icon: BarChart3 },
  { id: 'settings', labelKey: 'settings', Icon: Settings },
];

export default function ManagerDashboard() {
  const { user, logout, getActiveRestaurantId, getActiveBranchInfo } = useAuth();
  const { t, fontFamily } = useLanguage();
  const restaurantId = getActiveRestaurantId();
  const branchInfo = getActiveBranchInfo();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [orders, setOrders] = useState([]);
  const [tables, setTables] = useState([]);

  const loadKpis = useCallback(async () => {
    try {
      const bizDate = getBusinessDate();
      const [oRes, tsRes, tRes] = await Promise.allSettled([
        api.get('/orders', { params: { date: bizDate, restaurant_id: restaurantId } }),
        api.get('/reports/total-sales', { params: { date: bizDate, restaurant_id: restaurantId } }),
        api.get('/tables', { params: { restaurant_id: restaurantId } }),
      ]);
      const srvOrders = oRes.status === 'fulfilled' ? extractOrdersList(oRes.value?.data) : [];
      const tsOrders = tsRes.status === 'fulfilled' ? extractOrdersList(tsRes.value?.data) : [];
      setOrders(mergeOrdersWithFallback(srvOrders, tsOrders));
      if (tRes.status === 'fulfilled') {
        const td = tRes.value?.data;
        setTables(Array.isArray(td) ? td : td?.tables || []);
      }
    } catch (_) {}
  }, [restaurantId]);

  useEffect(() => {
    loadKpis();
  }, [loadKpis]);

  useEffect(() => {
    return eventBus.on('navigate_tab', (tab) => {
      if (NAV_ITEMS.some((n) => n.id === tab)) {
        setActiveTab(tab);
      }
    });
  }, []);

  const todayRevenue = orders.reduce((s, o) => s + getOrderTotal(o), 0);
  const pendingOrders = orders.filter((o) => String(o.status || '').toLowerCase() === 'pending').length;
  const activeTables = tables.filter((tb) => tb.is_active !== false).length;
  const topSellers = aggregateItemWiseSales(orders).rows.slice(0, 3);

  const renderContent = () => {
    switch (activeTab) {
      case 'menu':
        return <MenuManagement key={`menu-${restaurantId}`} restaurantId={restaurantId} />;
      case 'catering':
        return <CateringManagement key={`catering-${restaurantId}`} restaurantId={restaurantId} />;
      case 'orders':
        return <OrdersManagement key={`orders-${restaurantId}`} restaurantId={restaurantId} />;
      case 'tables':
        return <TableManagement key={`tables-${restaurantId}`} restaurantId={restaurantId} />;
      case 'inventory':
        return <InventoryManagement key={`inventory-${restaurantId}`} restaurantId={restaurantId} />;
      case 'consumption':
        return <ConsumptionReports key={`consumption-${restaurantId}`} restaurantId={restaurantId} />;
      case 'payments':
        return <PaymentsManagement key={`payments-${restaurantId}`} restaurantId={restaurantId} />;
      case 'reports':
        return <ReportsManagement key={`reports-${restaurantId}`} restaurantId={restaurantId} branchInfo={branchInfo} />;
      case 'settings':
        return <SettingsManagement key={`settings-${restaurantId}`} restaurantId={restaurantId} branchInfo={branchInfo} />;
      default:
        return (
          <ScrollView style={{ flex: 1 }}>
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Today Orders</Text>
                <Text style={styles.kpiVal}>{orders.length}</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Today Revenue</Text>
                <Text style={[styles.kpiVal, { color: COLORS.success }]}>₹{todayRevenue.toFixed(2)}</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Pending Orders</Text>
                <Text style={[styles.kpiVal, { color: COLORS.warning }]}>{pendingOrders}</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Active Tables</Text>
                <Text style={[styles.kpiVal, { color: COLORS.accent }]}>{activeTables}</Text>
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.panel}>
                <Text style={styles.panelTitle}>Top 3 Best Sellers</Text>
                {topSellers.length === 0 ? (
                  <Text style={styles.muted}>No sales data yet today.</Text>
                ) : (
                  topSellers.map((it, idx) => (
                    <View key={idx} style={styles.listRow}>
                      <Text style={styles.rowBold}>#{idx + 1} {it.name}</Text>
                      <Text style={styles.rowMuted}>{it.quantity} sold • ₹{it.revenue.toFixed(2)}</Text>
                    </View>
                  ))
                )}
              </View>

              <View style={styles.panel}>
                <Text style={styles.panelTitle}>Live Recent Orders</Text>
                {orders.slice(0, 6).map((o, idx) => (
                  <View key={o.id || idx} style={styles.listRow}>
                    <Text style={styles.rowBold}>Bill #{o.bill_number || o.id} ({o.order_type || 'take-away'})</Text>
                    <Text style={styles.rowAccent}>₹{getOrderTotal(o).toFixed(2)}</Text>
                  </View>
                ))}
                {orders.length === 0 && <Text style={styles.muted}>No recent orders.</Text>}
              </View>
            </View>
          </ScrollView>
        );
    }
  };

  return (
    <View style={styles.root}>
      {/* Sidebar */}
      <View style={styles.sidebar}>
        <View style={styles.brandBox}>
          <Text style={[styles.brandName, { fontFamily }]}>{branchInfo.name}</Text>
          <Text style={styles.brandSub}>{branchInfo.branchName || 'Manager Portal'}</Text>
        </View>

        <ScrollView style={{ flex: 1 }}>
          {NAV_ITEMS.map(({ id, labelKey, Icon }) => {
            const active = activeTab === id;
            return (
              <TouchableOpacity
                key={id}
                style={[styles.navItem, active && styles.navItemActive]}
                onPress={() => setActiveTab(id)}
              >
                <Icon size={18} color={active ? '#fff' : '#94A3B8'} />
                <Text style={[styles.navText, active && styles.navTextActive, { fontFamily }]}>
                  {t(labelKey)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.sidebarFooter}>
          <Text style={styles.userEmail} numberOfLines={1}>{user?.name || user?.email}</Text>
          <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
            <LogOut size={16} color="#fff" />
            <Text style={styles.logoutTxt}>{t('logout')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content */}
      <View style={styles.main}>
        <View style={styles.topHeader}>
          <Text style={[styles.pageTitle, { fontFamily }]}>
            {t(NAV_ITEMS.find((n) => n.id === activeTab)?.labelKey || 'dashboard')}
          </Text>
        </View>
        <View style={styles.content}>{renderContent()}</View>
      </View>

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
  kpiRow: { flexDirection: 'row', gap: 12, marginBottom: 18 },
  kpiCard: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  kpiVal: { fontSize: 24, fontWeight: '800', color: COLORS.text, marginTop: 4 },
  twoCol: { flexDirection: 'row', gap: 14 },
  panel: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  panelTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 12 },
  listRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceAlt },
  rowBold: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  rowMuted: { fontSize: 13, color: COLORS.textMuted },
  rowAccent: { fontSize: 13, fontWeight: '800', color: COLORS.accent },
  muted: { color: COLORS.textMuted, fontSize: 13 },
});
