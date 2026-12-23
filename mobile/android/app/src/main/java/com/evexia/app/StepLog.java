package com.evexia.app;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.NavigableMap;
import java.util.TreeMap;

/**
 * Turns the readings of the step sensor into steps for each day. No Android code here, so it can be tested alone.
 *
 * The sensor gives one number: all steps since the phone was started. So a day is the sum of the
 * differences between readings. When we cannot know the day of some steps, we leave them out.
 *
 * "Elapsed" is milliseconds since the phone was started. A change of the clock does not touch it.
 */
final class StepLog {

    /** The same time zone as backend/app/clock.py. */
    static final ZoneId ZONE = ZoneId.of("Asia/Manila");
    /** The API takes today and the 7 days before it. */
    static final int DAYS = 8;
    /** Steps over midnight belong to the new day only when the two readings are this close. */
    static final long MIDNIGHT_GAP_MS = 10 * 60_000;
    /** Nobody makes more steps in a second. More than this is a fault in the sensor. */
    private static final int STEPS_PER_SECOND = 5;
    /** The sensor can be some seconds late. */
    private static final int LATE_STEPS = 50;
    /** A number that is a little lower is an old reading. Much lower means that the sensor began again. */
    private static final long OLD_READING = 100;

    private static final String VERSION = "1";

    private boolean on;
    /** Which start of the phone the last reading is from. -1 when the phone does not say. */
    private int boot = -1;
    private long elapsed;
    /** The last reading, or -1 when there is none since the person turned counting on. */
    private long count = -1;
    /** The day that changed last is at the end. */
    private final LinkedHashMap<LocalDate, Long> days = new LinkedHashMap<>();

    static LocalDate day(long wallMs) {
        return Instant.ofEpochMilli(wallMs).atZone(ZONE).toLocalDate();
    }

    boolean isOn() {
        return on;
    }

    /** Does nothing when counting is already on, so a second call loses no steps. */
    void turnOn(int nowBoot, long nowElapsed) {
        if (on) return;
        on = true;
        boot = nowBoot;
        elapsed = nowElapsed;
        count = -1;
    }

    /** Keeps the days. Forgets the last reading, so steps made while counting is off are never added. */
    void turnOff() {
        on = false;
        count = -1;
    }

    void clear() {
        turnOff();
        days.clear();
    }

    /** Deletes the days. If counting is on it goes on from zero, and only from now. */
    void startAgain(int nowBoot, long nowElapsed) {
        boolean goOn = on;
        clear();
        if (goOn) turnOn(nowBoot, nowElapsed);
    }

    /** The account already has this number for the day. The higher number counts; they are never added together. */
    void atLeast(LocalDate day, long steps) {
        Long own = days.get(day);
        if (steps > 0 && (own == null || steps > own)) put(day, steps);
    }

    /**
     * One reading of the sensor.
     *
     * @param reading      steps since the phone was started
     * @param eventElapsed when the sensor made this reading. It can be long before now
     */
    void read(long reading, long eventElapsed, int nowBoot, long nowElapsed, long nowWall) {
        if (!on || reading < 0) return;
        boolean restarted = boot != nowBoot && boot != -1 && nowBoot != -1;
        if (restarted) {
            // The sensor began again at 0 when the phone started, and counting was already on.
            boot = nowBoot;
            elapsed = 0;
            if (count >= 0) count = 0;
        } else if (nowElapsed < elapsed) {
            // Started again, on a phone that does not say so.
            elapsed = 0;
            if (count >= 0) count = 0;
        }

        // The time of an event is never in the future, and never before the last one.
        long at = Math.max(elapsed, Math.min(eventElapsed, nowElapsed));
        LocalDate day = day(nowWall - (nowElapsed - at));
        LocalDate lastDay = day(nowWall - (nowElapsed - elapsed));
        long gap = at - elapsed;

        if (count < 0) {
            // The first reading only says where to begin.
            begin(reading, at, day);
            return;
        }
        long steps = reading - count;
        if (steps < 0) {
            if (-steps > OLD_READING) begin(reading, at, day);
            return;
        }
        if (steps > LATE_STEPS + gap * STEPS_PER_SECOND / 1000) {
            begin(reading, at, day);
            return;
        }
        count = reading;
        elapsed = at;
        if (steps > 0 && !day.equals(lastDay) && gap > MIDNIGHT_GAP_MS) return;
        put(day, days.getOrDefault(day, 0L) + steps);
    }

    /**
     * Keeps the DAYS days that changed last. Not the newest dates: a clock that was far ahead would then delete
     * the good days, or keep its own wrong days for years.
     */
    private void put(LocalDate day, long steps) {
        days.remove(day);
        days.put(day, steps);
        if (days.size() > DAYS) {
            Iterator<LocalDate> oldest = days.keySet().iterator();
            oldest.next();
            oldest.remove();
        }
    }

    private void begin(long reading, long at, LocalDate day) {
        count = reading;
        elapsed = at;
        if (!days.containsKey(day)) put(day, 0);
    }

    /** The steps of a day, or null when nothing was counted. */
    Long steps(LocalDate day) {
        return days.get(day);
    }

    /** Today and the 7 days before it, only those with a number, oldest first. */
    NavigableMap<LocalDate, Long> lastDays(LocalDate today) {
        return new TreeMap<>(days).subMap(today.minusDays(DAYS - 1), true, today, true);
    }

    /** For example "1;on;12;360000;5120;2026-12-22=4000,2026-12-23=1120". */
    String save() {
        StringBuilder text = new StringBuilder();
        for (Map.Entry<LocalDate, Long> day : days.entrySet()) {
            if (text.length() > 0) text.append(',');
            text.append(day.getKey()).append('=').append(day.getValue());
        }
        return String.join(
            ";",
            VERSION,
            on ? "on" : "off",
            Integer.toString(boot),
            Long.toString(elapsed),
            Long.toString(count),
            text
        );
    }

    /** Text that we cannot read gives an empty log that is off. We never guess a number. */
    static StepLog load(String text) {
        StepLog log = new StepLog();
        if (text == null) return log;
        try {
            String[] parts = text.split(";", -1);
            if (parts.length != 6 || !parts[0].equals(VERSION)) return new StepLog();
            log.on = parts[1].equals("on");
            log.boot = Integer.parseInt(parts[2]);
            log.elapsed = Long.parseLong(parts[3]);
            log.count = Long.parseLong(parts[4]);
            if (!parts[5].isEmpty()) {
                for (String day : parts[5].split(",")) {
                    String[] pair = day.split("=", -1);
                    long steps = Long.parseLong(pair[1]);
                    if (steps < 0) return new StepLog();
                    log.put(LocalDate.parse(pair[0]), steps);
                }
            }
            return log;
        } catch (NumberFormatException | DateTimeParseException | ArrayIndexOutOfBoundsException e) {
            return new StepLog();
        }
    }
}
