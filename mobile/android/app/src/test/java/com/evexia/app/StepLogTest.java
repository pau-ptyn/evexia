package com.evexia.app;

import static org.junit.Assert.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import org.junit.Before;
import org.junit.Test;

public class StepLogTest {

    private static final long SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE;
    private static final LocalDate D22 = LocalDate.of(2026, 12, 22), D23 = LocalDate.of(2026, 12, 23);

    private StepLog log = new StepLog();
    private int boot = 7;
    /** When the phone was started. */
    private long bootWall = manila("2026-12-22T08:00");

    private static long manila(String time) {
        return LocalDateTime.parse(time).atZone(StepLog.ZONE).toInstant().toEpochMilli();
    }

    private void on(String time) {
        log.turnOn(boot, manila(time) - bootWall);
    }

    private void read(long count, String time) {
        late(count, time, time);
    }

    /** A reading made at one time that comes to us later. */
    private void late(long count, String made, String now) {
        log.read(count, manila(made) - bootWall, boot, manila(now) - bootWall, manila(now));
    }

    @Before
    public void turnOn() {
        on("2026-12-22T10:00");
    }

    @Test
    public void firstReadingAddsNothing() {
        read(5000, "2026-12-22T10:00");
        assertEquals(Long.valueOf(0), log.steps(D22));
        read(5012, "2026-12-22T10:01");
        read(5030, "2026-12-22T10:02");
        assertEquals(Long.valueOf(30), log.steps(D22));
    }

    @Test
    public void firstReadingWithOldTimeDoesNotTouchYesterday() {
        log = new StepLog();
        on("2026-12-23T10:00");
        late(5000, "2026-12-22T20:00", "2026-12-23T10:00");
        assertNull(log.steps(D22));
        assertEquals(Long.valueOf(0), log.steps(D23));
    }

    @Test
    public void nothingIsCountedWhileOff() {
        StepLog off = new StepLog();
        off.read(100, 1000, 1, 1000, manila("2026-12-22T10:00"));
        assertTrue(off.lastDays(D22).isEmpty());

        read(100, "2026-12-22T10:00");
        read(150, "2026-12-22T10:10");
        log.turnOff();
        read(400, "2026-12-22T11:00");
        on("2026-12-22T12:00");
        read(900, "2026-12-22T12:00");
        read(910, "2026-12-22T12:01");
        assertEquals(Long.valueOf(60), log.steps(D22));
    }

    @Test
    public void secondStartLosesNothing() {
        read(100, "2026-12-22T10:00");
        on("2026-12-22T10:05");
        read(150, "2026-12-22T10:10");
        assertEquals(Long.valueOf(50), log.steps(D22));
    }

    @Test
    public void midnightIsInManila() {
        assertEquals(D22, StepLog.day(manila("2026-12-23T00:00") - 1));
        assertEquals(D23, StepLog.day(manila("2026-12-23T00:00")));
        read(100, "2026-12-22T23:50");
        read(200, "2026-12-22T23:59");
        read(210, "2026-12-23T00:01");
        assertEquals(Long.valueOf(100), log.steps(D22));
        assertEquals(Long.valueOf(10), log.steps(D23));
    }

    @Test
    public void lateReadingsGoToTheDayTheyWereMade() {
        read(100, "2026-12-22T23:30");
        late(500, "2026-12-22T23:55", "2026-12-23T00:20");
        late(520, "2026-12-23T00:02", "2026-12-23T00:20");
        assertEquals(Long.valueOf(400), log.steps(D22));
        assertEquals(Long.valueOf(20), log.steps(D23));
    }

    @Test
    public void stepsOfAnUnknownDayAreLeftOut() {
        read(100, "2026-12-22T20:00");
        read(3100, "2026-12-23T07:00");
        assertEquals(Long.valueOf(0), log.steps(D22));
        assertNull(log.steps(D23));
        read(3150, "2026-12-23T07:01");
        assertEquals(Long.valueOf(50), log.steps(D23));
    }

    @Test
    public void serviceKilledAndStartedAgainOnTheSameDay() {
        read(100, "2026-12-22T10:00");
        log = StepLog.load(log.save());
        read(1100, "2026-12-22T12:00");
        assertEquals(Long.valueOf(1000), log.steps(D22));
    }

    @Test
    public void restartOfThePhoneBeginsAtZero() {
        read(5000, "2026-12-22T10:00");
        read(5100, "2026-12-22T10:30");
        log = StepLog.load(log.save());
        boot++;
        bootWall = manila("2026-12-22T11:00");
        read(40, "2026-12-22T11:05");
        read(60, "2026-12-22T11:06");
        assertEquals(Long.valueOf(160), log.steps(D22));
    }

    @Test
    public void restartIsSeenEvenWhenTheNewNumberIsHigher() {
        read(10, "2026-12-22T10:00");
        boot++;
        bootWall = manila("2026-12-22T11:00");
        read(300, "2026-12-22T12:00");
        assertEquals(Long.valueOf(300), log.steps(D22));
    }

    @Test
    public void restartOnAnEarlierDayThanTheReadingIsLeftOut() {
        read(10, "2026-12-22T10:00");
        boot++;
        bootWall = manila("2026-12-22T11:00");
        read(300, "2026-12-23T09:00");
        assertEquals(Long.valueOf(0), log.steps(D22));
        assertNull(log.steps(D23));
    }

    @Test
    public void restartBeforeAnyReadingIsOnlyABeginning() {
        boot++;
        bootWall = manila("2026-12-22T11:00");
        read(300, "2026-12-22T12:00");
        assertEquals(Long.valueOf(0), log.steps(D22));
    }

    @Test
    public void sensorThatBeginsAgainWithoutRestart() {
        read(5000, "2026-12-22T10:00");
        read(3, "2026-12-22T10:10");
        read(10, "2026-12-22T10:11");
        assertEquals(Long.valueOf(7), log.steps(D22));
    }

    @Test
    public void oldReadingIsNotCountedTwice() {
        read(5000, "2026-12-22T10:00");
        read(5050, "2026-12-22T10:01");
        read(5020, "2026-12-22T10:02");
        read(5060, "2026-12-22T10:03");
        assertEquals(Long.valueOf(60), log.steps(D22));
    }

    @Test
    public void impossibleJumpIsNotCounted() {
        read(100, "2026-12-22T10:00");
        read(900100, "2026-12-22T10:01");
        read(900110, "2026-12-22T10:02");
        assertEquals(Long.valueOf(10), log.steps(D22));
    }

    @Test
    public void wrongEventTimeIsHeldBetweenLastAndNow() {
        read(100, "2026-12-22T10:00");
        late(120, "2026-12-24T10:00", "2026-12-22T10:01");
        late(130, "2026-12-22T08:00", "2026-12-22T10:02");
        assertEquals(Long.valueOf(30), log.steps(D22));
        assertEquals(1, log.lastDays(LocalDate.of(2026, 12, 24)).size());
    }

    @Test
    public void changedClockDoesNotMakeAGap() {
        read(100, "2026-12-22T10:00");
        bootWall += 24 * HOUR;
        read(110, "2026-12-23T10:01");
        assertEquals(Long.valueOf(10), log.steps(D23));
    }

    @Test
    public void keepsEightDaysAndHidesTheFuture() {
        long count = 0;
        for (int i = 0; i < 12; i++) {
            LocalDate day = D22.plusDays(i);
            read(count, day + "T12:00");
            read(count += 10, day + "T12:01");
        }
        LocalDate last = D22.plusDays(11);
        assertEquals(StepLog.DAYS, log.lastDays(last).size());
        assertEquals(last.minusDays(7), log.lastDays(last).firstKey());
        assertNull(log.steps(last.minusDays(8)));
        assertEquals(7, log.lastDays(last.minusDays(1)).size());
    }

    @Test
    public void clockFarAheadDoesNotDeleteTheHistory() {
        weekOfTenSteps();
        LocalDate last = D22.plusDays(7);
        long right = bootWall;
        bootWall += 3650 * 24 * HOUR;
        read(80, last.plusDays(3650) + "T12:02");
        read(85, last.plusDays(3650) + "T12:03");
        bootWall = right;
        read(90, last + "T12:04");
        assertEquals(Long.valueOf(15), log.steps(last));
        // The wrong day takes one place, so only the oldest day is gone.
        assertEquals(StepLog.DAYS - 1, log.lastDays(last).size());
        assertNull(log.steps(D22));
        assertEquals(Long.valueOf(10), log.steps(D22.plusDays(1)));
    }

    @Test
    public void manyDaysWithTheClockAheadDoNotPushOutToday() {
        read(0, "2026-12-22T12:00");
        long right = bootWall;
        for (int i = 1; i <= 12; i++) {
            bootWall = right + (3650 + i) * 24 * HOUR;
            read(i, D22.plusDays(3650 + i) + "T12:00");
        }
        bootWall = right;
        read(20, "2026-12-22T12:10");
        log = StepLog.load(log.save());
        read(25, "2026-12-22T12:11");
        assertEquals(1, log.lastDays(D22).size());
        assertEquals(Long.valueOf(13), log.steps(D22));
    }

    private void weekOfTenSteps() {
        for (int i = 0; i < StepLog.DAYS; i++) {
            LocalDate day = D22.plusDays(i);
            read(10 * i, day + "T12:00");
            read(10 * i + 10, day + "T12:01");
        }
    }

    @Test
    public void goesOnFromTheNumberOfTheAccount() {
        // Log out and log in on the same day: the phone is empty, the account has 5000.
        log.clear();
        on("2026-12-22T11:00");
        log.atLeast(D22, 5000);
        read(900, "2026-12-22T11:00");
        read(930, "2026-12-22T11:01");
        assertEquals(Long.valueOf(5030), log.steps(D22));
    }

    @Test
    public void theNumberOfTheAccountIsNeverAdded() {
        read(100, "2026-12-22T10:00");
        read(150, "2026-12-22T10:01");
        log.atLeast(D22, 50);
        log.atLeast(D22, 40);
        assertEquals(Long.valueOf(50), log.steps(D22));
        log.atLeast(D22, 60);
        log.atLeast(D22, 60);
        read(155, "2026-12-22T10:02");
        assertEquals(Long.valueOf(65), log.steps(D22));
    }

    @Test
    public void noNumberInTheAccountMakesNoDay() {
        log.atLeast(D22, 0);
        log.atLeast(D22, -5);
        assertNull(log.steps(D22));
    }

    @Test
    public void startAgainDeletesTheDaysAndGoesOnFromZero() {
        read(100, "2026-12-22T10:00");
        read(150, "2026-12-22T10:10");
        log.startAgain(boot, manila("2026-12-22T10:20") - bootWall);
        assertTrue(log.isOn());
        assertNull(log.steps(D22));
        read(400, "2026-12-22T10:20");
        read(407, "2026-12-22T10:21");
        assertEquals(Long.valueOf(7), log.steps(D22));
    }

    @Test
    public void startAgainLeavesCountingOffWhenItWasOff() {
        read(100, "2026-12-22T10:00");
        log.turnOff();
        log.startAgain(boot, manila("2026-12-22T10:20") - bootWall);
        assertFalse(log.isOn());
        assertNull(log.steps(D22));
    }

    @Test
    public void turnOffKeepsTheDaysAndClearDeletesThem() {
        read(100, "2026-12-22T10:00");
        read(150, "2026-12-22T10:10");
        log.turnOff();
        assertEquals(Long.valueOf(50), log.steps(D22));
        log.clear();
        read(200, "2026-12-22T10:11");
        assertFalse(log.isOn());
        assertTrue(log.lastDays(D22).isEmpty());
        assertTrue(StepLog.load(log.save()).lastDays(D22).isEmpty());
    }

    @Test
    public void savesAndLoads() {
        read(100, "2026-12-22T10:00");
        read(150, "2026-12-22T10:10");
        String text = log.save();
        assertEquals("1;on;7;7800000;150;2026-12-22=50", text);
        assertEquals(text, StepLog.load(text).save());
    }

    @Test
    public void damagedTextGivesAnEmptyLogThatIsOff() {
        String[] bad = { null, "", "x", "2;on;7;1;1;", "1;on;7;1;x;", "1;on;7;1;1;2026-12-22", "1;on;7;1;1;2026-13-40=5", "1;on;7;1;1;2026-12-22=-5" };
        for (String text : bad) {
            StepLog empty = StepLog.load(text);
            assertFalse(empty.isOn());
            assertTrue(empty.lastDays(D22).isEmpty());
        }
    }
}
