package com.evexia.app;

import static org.junit.Assert.*;

import java.io.File;
import java.io.IOException;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class OldFilesTest {

    private static final long MINUTE = 60_000;
    private static final long NOW = 1_800_000_000_000L;

    @Rule
    public TemporaryFolder folder = new TemporaryFolder();

    private File pictures, cache;

    @Before
    public void folders() throws IOException {
        pictures = folder.newFolder("Pictures");
        cache = folder.newFolder("cache");
    }

    private static File file(File in, String name, long age) throws IOException {
        File file = new File(in, name);
        assertTrue(file.createNewFile());
        assertTrue(file.setLastModified(NOW - age));
        return file;
    }

    @Test
    public void onlyPhotosOlderThanTenMinutesGo() throws IOException {
        File old = file(pictures, "JPEG_20261223_120000_1.jpg", 11 * MINUTE);
        File capitals = file(pictures, "OLD.JPEG", 11 * MINUTE);
        File fresh = file(pictures, "JPEG_20261223_121000_2.jpg", 9 * MINUTE);
        OldFiles.clean(pictures, cache, NOW, false);
        assertFalse(old.exists());
        assertFalse(capitals.exists());
        assertTrue(fresh.exists());
    }

    @Test
    public void aNewStartRemovesEveryPhoto() throws IOException {
        File fresh = file(pictures, "JPEG_1.jpg", 0);
        OldFiles.clean(pictures, cache, NOW, true);
        assertFalse(fresh.exists());
    }

    @Test
    public void aFileFromTheFutureGoesToo() throws IOException {
        // The clock of the phone was wrong when the photo was taken.
        File future = file(pictures, "JPEG_1.jpg", -60 * MINUTE);
        OldFiles.clean(pictures, cache, NOW, false);
        assertFalse(future.exists());
    }

    @Test
    public void oldDownloadsGoButNotOnesThatMayStillBeShared() throws IOException {
        File old = file(cache, "evexia-data.json", 11 * MINUTE);
        File fresh = file(cache, "evexia-new.json", MINUTE);
        OldFiles.clean(pictures, cache, NOW, true);
        assertFalse(old.exists());
        assertTrue(fresh.exists());
    }

    @Test
    public void otherFilesAndFoldersStay() throws IOException {
        File text = file(pictures, "notes.txt", 60 * MINUTE);
        File other = file(cache, "other.json", 60 * MINUTE);
        File picture = file(cache, "picture.jpg", 60 * MINUTE);
        File inside = new File(pictures, "folder.jpg");
        assertTrue(inside.mkdir());
        File deep = file(inside, "deep.jpg", 60 * MINUTE);
        assertTrue(inside.setLastModified(NOW - 60 * MINUTE));
        OldFiles.clean(pictures, cache, NOW, true);
        for (File file : new File[] { text, other, picture, inside, deep }) assertTrue(file.getName(), file.exists());
    }

    @Test
    public void missingFoldersAreFine() {
        OldFiles.clean(null, null, NOW, true);
        OldFiles.clean(new File(pictures, "none"), new File(cache, "none"), NOW, false);
    }
}
