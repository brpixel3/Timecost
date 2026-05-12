import * as SQLite from 'expo-sqlite';
import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Modal, TextInput, SafeAreaView } from 'react-native';
import { StatusBar } from 'expo-status-bar';

export default function MainDashboard() {
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [dailyGoal, setDailyGoal] = useState(7200); // in seconds (2 hours)
  const [credits, setCredits] = useState(2);
  const [totalMoneySpent, setTotalMoneySpent] = useState(0);
  const [totalOvertimeMinutes, setTotalOvertimeMinutes] = useState(0);
  const [hasDeductedToday, setHasDeductedToday] = useState(0);
  
  // Mock screen time
  const [currentScreenTime, setCurrentScreenTime] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const lastOvertimeUpdate = useRef(-1);

  // Modal state
  const [goalModalVisible, setGoalModalVisible] = useState(false);
  const [tempGoalHours, setTempGoalHours] = useState('2');
  const [tempGoalMinutes, setTempGoalMinutes] = useState('0');

  useEffect(() => {
    async function initDb() {
      const database = await SQLite.openDatabaseAsync('timecost.db');
      setDb(database);
      
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS user_stats (
          id INTEGER PRIMARY KEY NOT NULL,
          daily_goal INTEGER DEFAULT 7200,
          credits INTEGER DEFAULT 2,
          total_money_spent REAL DEFAULT 0,
          total_overtime_minutes INTEGER DEFAULT 0,
          has_deducted_today INTEGER DEFAULT 0
        );
      `);

      const row = await database.getFirstAsync<{
        daily_goal: number;
        credits: number;
        total_money_spent: number;
        total_overtime_minutes: number;
        has_deducted_today: number;
      }>('SELECT * FROM user_stats WHERE id = 1');

      if (!row) {
        await database.runAsync(
          'INSERT INTO user_stats (id, daily_goal, credits, total_money_spent, total_overtime_minutes, has_deducted_today) VALUES (?, ?, ?, ?, ?, ?)',
          1, 7200, 2, 0, 0, 0
        );
      } else {
        setDailyGoal(row.daily_goal);
        setCredits(row.credits);
        setTotalMoneySpent(row.total_money_spent);
        setTotalOvertimeMinutes(row.total_overtime_minutes);
        setHasDeductedToday(row.has_deducted_today);
      }
    }
    
    initDb();

    // Start mock timer (accelerated for demonstration purposes: 1 real second = 60 screen seconds, so it's easier to see)
    // Actually, let's keep it 1:1 but we can let user change it. For now, 1:1.
    timerRef.current = setInterval(() => {
      setCurrentScreenTime(prev => prev + 1); // increment by 1 second every 1 second
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Monitor screen time for deductions
  useEffect(() => {
    if (currentScreenTime > dailyGoal) {
      if (hasDeductedToday === 0) {
        // Trigger deduction
        const newCredits = Math.max(0, credits - 1);
        const newTotalSpent = totalMoneySpent + 2.99; // cost per credit
        
        if (db) {
          db.runAsync(
            'UPDATE user_stats SET credits = ?, total_money_spent = ?, has_deducted_today = 1 WHERE id = 1',
            newCredits, newTotalSpent
          );
        }
        
        setCredits(newCredits);
        setTotalMoneySpent(newTotalSpent);
        setHasDeductedToday(1);
        
        Alert.alert(
          "Time Tax Deducted!", 
          "You have exceeded your daily screen time limit. 1 Credit (¥2.99) has been deducted from your life balance."
        );
      }
      
      // Update overtime minutes (roughly every 60 seconds of overtime)
      const overtimeSeconds = currentScreenTime - dailyGoal;
      if (overtimeSeconds > 0 && overtimeSeconds % 60 === 0 && lastOvertimeUpdate.current !== currentScreenTime) {
        lastOvertimeUpdate.current = currentScreenTime;
        setTotalOvertimeMinutes(prev => {
          const newTotalOvertime = prev + 1;
          if (db) {
            db.runAsync('UPDATE user_stats SET total_overtime_minutes = ? WHERE id = 1', newTotalOvertime);
          }
          return newTotalOvertime;
        });
      }
    }
  }, [currentScreenTime, dailyGoal, credits, totalMoneySpent, hasDeductedToday, db]);

  const saveGoal = () => {
    const hours = parseInt(tempGoalHours) || 0;
    const minutes = parseInt(tempGoalMinutes) || 0;
    const totalSeconds = hours * 3600 + minutes * 60;
    
    if (totalSeconds > 0) {
      if (db) {
        db.runAsync('UPDATE user_stats SET daily_goal = ? WHERE id = 1', totalSeconds);
      }
      setDailyGoal(totalSeconds);
      setGoalModalVisible(false);
    } else {
      Alert.alert("Invalid Goal", "Please set a goal greater than 0.");
    }
  };

  const buyCredits = () => {
    Alert.alert(
      "Buy Credits",
      "Pay ¥2.99 for 1 Credit?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Pay with Apple/Google Pay", 
          onPress: () => {
            const newCredits = credits + 1;
            if (db) {
              db.runAsync('UPDATE user_stats SET credits = ? WHERE id = 1', newCredits);
            }
            setCredits(newCredits);
            // We can also reset deduction for the day if they buy more, but let's keep it simple
          }
        }
      ]
    );
  };

  const showTotalCost = () => {
    Alert.alert("The Settlement", `Total Cost Of Time: ¥${totalMoneySpent.toFixed(2)}`);
  };

  const showTotalOvertime = () => {
    Alert.alert("The Settlement", `Total Overtime: ${totalOvertimeMinutes} minutes wasted.`);
  };

  // Mock function to advance time by 10 minutes for easier testing
  const fastForwardTime = () => {
    setCurrentScreenTime(prev => prev + 600);
  };

  const resetTest = async () => {
    if (db) {
      await db.runAsync(
        'UPDATE user_stats SET daily_goal = ?, credits = ?, total_money_spent = ?, total_overtime_minutes = ?, has_deducted_today = ? WHERE id = 1',
        7200, 2, 0, 0, 0
      );
    }
    setDailyGoal(7200);
    setCredits(2);
    setTotalMoneySpent(0);
    setTotalOvertimeMinutes(0);
    setHasDeductedToday(0);
    setCurrentScreenTime(0);
    lastOvertimeUpdate.current = -1;
  };

  const formatTime = (seconds: number) => {
    const isNegative = seconds < 0;
    const absSeconds = Math.abs(seconds);
    const h = Math.floor(absSeconds / 3600);
    const m = Math.floor((absSeconds % 3600) / 60);
    const s = absSeconds % 60;
    return `${isNegative ? '-' : ''}${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const remainingSeconds = dailyGoal - currentScreenTime;
  const isOvertime = remainingSeconds < 0;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      
      {/* Top: The Death Clock */}
      <View style={styles.clockContainer}>
        <Text style={styles.clockLabel}>TIME REMAINING TODAY</Text>
        <Text style={[styles.clockTime, isOvertime && styles.clockTimeNegative]}>
          {formatTime(remainingSeconds)}
        </Text>
      </View>

      {/* Middle: Assets */}
      <View style={styles.assetsContainer}>
        <View style={styles.assetBox}>
          <Text style={styles.assetLabel}>REMAINING LIFE</Text>
          <Text style={styles.assetValue}>{credits} <Text style={styles.assetUnit}>CR</Text></Text>
        </View>
        <View style={styles.assetDivider} />
        <View style={styles.assetBox}>
          <Text style={styles.assetLabel}>MONEY BALANCE</Text>
          <Text style={styles.assetValue}>¥{(credits * 2.99).toFixed(2)}</Text>
        </View>
      </View>

      {/* Middle-Bottom: Actions */}
      <View style={styles.actionsContainer}>
        <TouchableOpacity style={styles.actionButton} onPress={() => setGoalModalVisible(true)}>
          <Text style={styles.actionButtonText}>SET DAILY GOAL</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionButton, styles.buyButton]} onPress={buyCredits}>
          <Text style={[styles.actionButtonText, styles.buyButtonText]}>BUY CREDITS</Text>
        </TouchableOpacity>
      </View>

      {/* Bottom: The Settlement */}
      <View style={styles.settlementContainer}>
        <TouchableOpacity style={styles.statsButton} onPress={showTotalCost}>
          <Text style={styles.statsButtonText}>Total Cost Of Time</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.statsButton} onPress={showTotalOvertime}>
          <Text style={styles.statsButtonText}>Total Overtime</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.statsButton} onPress={fastForwardTime}>
          <Text style={[styles.statsButtonText, {color: '#888'}]}>[Dev: +10 Mins]</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.statsButton} onPress={resetTest}>
          <Text style={[styles.statsButtonText, {color: '#888'}]}>[Dev: Reset All]</Text>
        </TouchableOpacity>
      </View>

      {/* Modal for Setting Goal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={goalModalVisible}
        onRequestClose={() => setGoalModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>Set Daily Limit</Text>
            
            <View style={styles.inputRow}>
              <View style={styles.inputGroup}>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={tempGoalHours}
                  onChangeText={setTempGoalHours}
                  maxLength={2}
                />
                <Text style={styles.inputLabel}>Hours</Text>
              </View>
              <Text style={styles.inputColon}>:</Text>
              <View style={styles.inputGroup}>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={tempGoalMinutes}
                  onChangeText={setTempGoalMinutes}
                  maxLength={2}
                />
                <Text style={styles.inputLabel}>Mins</Text>
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalButtonCancel} onPress={() => setGoalModalVisible(false)}>
                <Text style={styles.modalButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalButtonSave} onPress={saveGoal}>
                <Text style={[styles.modalButtonText, {color: '#000'}]}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000', // Black background
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 20,
  },
  clockContainer: {
    alignItems: 'center',
    marginTop: 60,
  },
  clockLabel: {
    color: '#888',
    fontSize: 14,
    letterSpacing: 2,
    fontWeight: '600',
    marginBottom: 10,
  },
  clockTime: {
    color: '#FFF',
    fontSize: 64,
    fontWeight: 'bold',
    fontVariant: ['tabular-nums'],
  },
  clockTimeNegative: {
    color: '#FF3B30', // Aggressive red for overtime
  },
  assetsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: 16,
    paddingVertical: 30,
    marginVertical: 40,
    borderWidth: 1,
    borderColor: '#333',
  },
  assetBox: {
    flex: 1,
    alignItems: 'center',
  },
  assetDivider: {
    width: 1,
    height: '60%',
    backgroundColor: '#333',
  },
  assetLabel: {
    color: '#888',
    fontSize: 12,
    letterSpacing: 1,
    marginBottom: 8,
  },
  assetValue: {
    color: '#FFF',
    fontSize: 32,
    fontWeight: '800',
  },
  assetUnit: {
    fontSize: 16,
    color: '#AAA',
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 15,
  },
  actionButton: {
    flex: 1,
    backgroundColor: '#222',
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#444',
  },
  actionButtonText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: 1,
  },
  buyButton: {
    backgroundColor: '#FFF',
    borderColor: '#FFF',
  },
  buyButtonText: {
    color: '#000',
  },
  settlementContainer: {
    marginTop: 'auto',
    alignItems: 'center',
    gap: 20,
    paddingTop: 40,
  },
  statsButton: {
    paddingBottom: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#444',
  },
  statsButtonText: {
    color: '#CCC',
    fontSize: 14,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalView: {
    width: '80%',
    backgroundColor: '#111',
    borderRadius: 20,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#333',
  },
  modalTitle: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 30,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 40,
  },
  inputGroup: {
    alignItems: 'center',
  },
  input: {
    backgroundColor: '#222',
    color: '#FFF',
    fontSize: 40,
    fontWeight: 'bold',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
    textAlign: 'center',
    minWidth: 80,
  },
  inputLabel: {
    color: '#888',
    marginTop: 10,
    fontSize: 14,
  },
  inputColon: {
    color: '#FFF',
    fontSize: 40,
    fontWeight: 'bold',
    marginHorizontal: 15,
    marginBottom: 25,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 15,
    width: '100%',
  },
  modalButtonCancel: {
    flex: 1,
    paddingVertical: 15,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#333',
  },
  modalButtonSave: {
    flex: 1,
    paddingVertical: 15,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#FFF',
  },
  modalButtonText: {
    color: '#FFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
