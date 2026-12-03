import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Printer, ArrowLeft } from 'lucide-react-native';
import { api } from '../../services/api';
import { getBusinessDate } from '../../services/billCounter';
import { getLocalBills, mergeServerAndLocalOrders } from '../../services/offlineSync';
import {
  filterOrdersByDateAndAc,
  aggregateHourlySales,
  aggregateItemWiseSales,
  extractOrdersList,
  mergeOrdersWithFallback,
  normalizeServerItemReport,
  normalizeServerHourlyReport,
} from '../../utils/reportUtils';
import {
  buildHourlyReportHtml,
  buildItemWiseReportHtml,
  printThermalHtml,
} from '../../services/printService';
import { COLORS } from '../../utils/theme';

export default function ReportView({ type = 'hourly', restaurantId, branchInfo, onBack }) {
  const [date, setDate] = useState(getBusinessDate());
  const [orders, setOrders] = useState([]);
  const [serverReportData, setServerReportData] = useState(null);
  const [totalSalesData, setTotalSalesData] = useState(null);

  const loadData = useCallback(async () => {
    const params = { date, restaurant_id: restaurantId };
    const reportEndpoint = type === 'hourly' ? '/reports/hourly' : '/reports/items';
    const [ordersRes, totalSalesRes, reportRes] = await Promise.allSettled([
      api.get('/orders', { params }),
      api.get('/reports/total-sales', { params }),
      api.get(reportEndpoint, { params }),
    ]);

    const srvOrders = ordersRes.status === 'fulfilled' ? extractOrdersList(ordersRes.value?.data) : [];
    const tsData = totalSalesRes.status === 'fulfilled' ? totalSalesRes.value?.data : null;
    const tsOrders = tsData ? extractOrdersList(tsData) : [];
    const combined = mergeOrdersWithFallback(srvOrders, tsOrders);
    const local = await getLocalBills(restaurantId);

    setOrders(mergeServerAndLocalOrders(combined, local));
    setTotalSalesData(tsData);
    setServerReportData(reportRes.status === 'fulfilled' ? reportRes.value?.data : null);
  }, [date, restaurantId, type]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = filterOrdersByDateAndAc(orders, {
    fromDate: date,
    toDate: date,
    acFilter: type === 'ac' ? 'ac' : 'all',
  });

  const isHourly = type === 'hourly';
  let agg = isHourly ? aggregateHourlySales(filtered) : aggregateItemWiseSales(filtered);
  if (agg.rows.length === 0) {
    if (isHourly) {
      const srvHourly = normalizeServerHourlyReport(serverReportData || totalSalesData);
      if (srvHourly.rows.length > 0) agg = srvHourly;
    } else if (type !== 'ac') {
      const srvItems = normalizeServerItemReport(serverReportData || totalSalesData);
      if (srvItems.rows.length > 0) agg = srvItems;
    }
  }

  const handlePrint = async () => {
    const title =
      type === 'hourly'
        ? `Hourly Report (${date})`
        : type === 'ac'
        ? `AC Item Report (${date})`
        : `Item-Wise Report (${date})`;
    const html = isHourly
      ? buildHourlyReportHtml(title, agg.rows, agg.totalRevenue, branchInfo)
      : buildItemWiseReportHtml(title, agg.rows, agg.totalRevenue, branchInfo);
    await printThermalHtml(html);
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <ArrowLeft size={16} color={COLORS.primary} />
          <Text style={styles.backTxt}>Back to Overview</Text>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TextInput style={styles.dateInput} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
          <TouchableOpacity style={styles.loadBtn} onPress={loadData}>
            <Text style={styles.btnTxt}>Load</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.printBtn} onPress={handlePrint}>
            <Printer size={15} color="#fff" />
            <Text style={styles.btnTxt}>Silent Thermal Print</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.table}>
        <View style={styles.thRow}>
          <Text style={[styles.th, { flex: 2 }]}>{isHourly ? 'Hour' : 'Item Name'}</Text>
          <Text style={styles.th}>{isHourly ? 'Bills' : 'Qty'}</Text>
          <Text style={styles.th}>Revenue</Text>
        </View>
        {agg.rows.map((r, idx) => (
          <View key={idx} style={styles.tr}>
            <Text style={[styles.td, { flex: 2, fontWeight: '700' }]}>{isHourly ? r.hourLabel : r.name}</Text>
            <Text style={styles.td}>{isHourly ? r.ordersCount : r.quantity}</Text>
            <Text style={[styles.td, { fontWeight: '800', color: COLORS.accent }]}>₹{Number(r.revenue || 0).toFixed(2)}</Text>
          </View>
        ))}
        <View style={styles.totalBar}>
          <Text style={styles.totalTxt}>Total Revenue</Text>
          <Text style={styles.totalVal}>₹{agg.totalRevenue.toFixed(2)}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  backTxt: { fontWeight: '700', color: COLORS.primary, fontSize: 13 },
  dateInput: { backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, width: 130 },
  loadBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 8 },
  printBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.accent, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  btnTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  table: { flex: 1, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 14 },
  thRow: { flexDirection: 'row', borderBottomWidth: 2, borderBottomColor: COLORS.border, paddingBottom: 8, marginBottom: 6 },
  th: { flex: 1, fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  tr: { flexDirection: 'row', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceAlt },
  td: { flex: 1, fontSize: 13, color: COLORS.text },
  totalBar: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 14, marginTop: 8, borderTopWidth: 2, borderTopColor: COLORS.border },
  totalTxt: { fontSize: 15, fontWeight: '800' },
  totalVal: { fontSize: 17, fontWeight: '800', color: COLORS.accent },
});
