package com.evexia.app;

import java.io.File;
import java.util.Locale;
import java.util.function.Predicate;

/**
 * Deletes what the app leaves in its own folders: photos taken for a meal (Capacitor makes one file for each)
 * and downloaded data. The page copies a photo at once, so the file is not needed after that.
 * No Android code here, so it can be tested alone.
 */
final class OldFiles {

    /** Long enough for the page to read a photo, or for another app to receive a shared file. */
    static final long KEEP_MS = 10 * 60_000;

    private OldFiles() {}

    /** Never throws. A file that cannot be deleted now is tried again the next time. */
    static void clean(File pictures, File cache, long now, boolean allPhotos) {
        delete(pictures, (name) -> name.endsWith(".jpg") || name.endsWith(".jpeg"), now, allPhotos);
        delete(cache, (name) -> name.startsWith("evexia-") && name.endsWith(".json"), now, false);
    }

    private static void delete(File folder, Predicate<String> ours, long now, boolean all) {
        try {
            File[] files = folder == null ? null : folder.listFiles();
            if (files == null) return;
            for (File file : files) {
                if (!ours.test(file.getName().toLowerCase(Locale.ROOT)) || !file.isFile()) continue;
                // Also a time far in the future: the clock was wrong, and the file would stay for long.
                if (all || Math.abs(now - file.lastModified()) > KEEP_MS) file.delete();
            }
        } catch (RuntimeException e) {
            // Cleaning must never stop the app.
        }
    }
}
