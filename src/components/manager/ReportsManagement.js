import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { Clock, FileSpreadsheet, Snowflake } from 'lucide-react-native';
import { api } from '../../services/api';
import ReportView from './ReportView';
import { COLORS } from '../../utils/theme';

export default function ReportsManagement({ restaurantId, branchInfo }) {
  const [drilldown, setDrilldown] = useState(null); // null | 'hourly' | 'items' | 'ac'
  const [weeklyData, setWeeklyData] = useState([
    { day: 'Mon', revenue: 0 },
    { day: 'Tue', revenue: 0 },
    { day: 'Wed', revenue: 0 },
    { day: 'Thu', revenue: 0 },
    { day: 'Fri', revenue: 0 },
    { day: 'Sat', revenue: 0 },
    { day: 'Sun', revenue: 0 },
  ]);
  const [paymentShares, setPaymentShares] = useState({ Cash: 45, UPI: 40, Card: 15 });

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/reports', { params: { restaurant_id: restaurantId } });
        if (Array.isArray(res.data?.weekly_revenue) && res.data.weekly_revenue.length > 0) {
          setWeeklyData(res.data.weekly_revenue);
        } else if (Array.isArray(res.data?.chart_data) && res.data.chart_data.length > 0) {
          setWeeklyData(res.data.chart_data.map((d) => ({ day: d.name, revenue: Number(d.revenue || 0) })));
        }
        if (res.data?.payment_breakdown) {
          setPaymentShares(res.data.payment_breakdown);
        } else if (Array.isArray(res.data?.payment_methods) && res.data.payment_methods.length > 0) {
          const totalPm = res.data.payment_methods.reduce((s, p) => s + Number(p.value || 0), 0);
          if (totalPm > 0) {
            const shares = {};
            for (const p of res.data.payment_methods) {
              shares[p.name] = Math.round((Number(p.value || 0) / totalPm) * 100);
            }
            setPaymentShares(shares);
          }
        }
      } catch (_) {}
    })();
  }, [restaurantId]);

  if (drilldown) {
    return (
      <ReportView
        type={drilldown}
        restaurantId={restaurantId}
        branchInfo={branchInfo}
        onBack={() => setDrilldown(null)}
      />
    );
  }

  const maxRev = Math.max(100, ...weeklyData.map((d) => Number(d.revenue || 0)));

  return (
    <ScrollView style={styles.container}>
      <View style={styles.drillRow}>
        <TouchableOpacity style={styles.drillCard} onPress={() => setDrilldown('hourly')}>
          <Clock size={22} color={COLORS.accent} />
          <Text style={styles.drillTitle}>Hourly Sales Report</Text>
          <Text style={styles.drillSub}>Inspect & print hourly bill totals</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.drillCard} onPress={() => setDrilldown('items')}>
          <FileSpreadsheet size={22} color={COLORS.success} />
          <Text style={styles.drillTitle}>Item-Wise Sales</Text>
          <Text style={styles.drillSub}>Quantity & revenue per menu item</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.drillCard} onPress={() => setDrilldown('ac')}>
          <Snowflake size={22} color="#0284C7" />
          <Text style={styles.drillTitle}>AC Hall Report</Text>
          <Text style={styles.drillSub}>AC-only sales & thermal print</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.cardTitle}>7-Day Revenue Trend</Text>
        <Svg width="100%" height={200} viewBox="0 0 560 200">
          {weeklyData.map((d, idx) => {
            const val = Number(d.revenue || 0);
            const barH = Math.max(8, (val / maxRev) * 140);
            const x = 30 + idx * 75;
            const y = 165 - barH;
            return (
              <React.Fragment key={d.day || idx}>
                <Rect x={x} y={y} width={42} height={barH} rx={6} fill={COLORS.accent} />
                <SvgText x={x + 21} y={185} fontSize="12" fill={COLORS.textMuted} textAnchor="middle">
                  {d.day}
                </SvgText>
              </React.Fragment>
            );
          })}
        </Svg>
      </View>

      <View style={styles.chartCard}>
        <Text style={styles.cardTitle}>Payment Method Breakdown</Text>
        {Object.entries(paymentShares).map(([label, pct]) => (
          <View key={label} style={styles.barItem}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
              <Text style={{ fontWeight: '700', color: COLORS.text }}>{label}</Text>
              <Text style={{ fontWeight: '700', color: COLORS.accent }}>{pct}%</Text>
            </View>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${Math.min(100, Number(pct || 0))}%` }]} />
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  drillRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  drillCard: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: COLORS.border, gap: 6 },
  drillTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  drillSub: { fontSize: 12, color: COLORS.textMuted },
  chartCard: { backgroundColor: '#fff', borderRadius: 12, padding: 18, borderWidth: 1, borderColor: COLORS.border, marginBottom: 16 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 12 },
  barItem: { marginBottom: 12 },
  barTrack: { height: 10, borderRadius: 5, backgroundColor: COLORS.surfaceAlt, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: COLORS.accent, borderRadius: 5 },
});
