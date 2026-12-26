package com.luadroid.ide;

import android.content.Context;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** Runs Python (Chaquopy, in process) and Luau (native binary, child process). */
final class Runner {
    static final long TIMEOUT_MS = 8000;
    static final int MAX_OUTPUT = 200 * 1024;

    private static final ExecutorService POOL = Executors.newSingleThreadExecutor();
    private static final Map<String, Process> PROCS = new ConcurrentHashMap<>();

    private Runner() {}

    static ExecutorService pool() {
        return POOL;
    }

    static void stop(String jobId) {
        Process p = PROCS.remove(jobId);
        if (p != null) p.destroyForcibly();
    }

    static String run(Context ctx, String jobId, String language, String code, String stdin) {
        long started = System.currentTimeMillis();
        JSONObject res;
        try {
            if ("python".equals(language)) {
                res = runPython(ctx, code, stdin);
            } else if ("luau".equals(language)) {
                res = runLuau(ctx, jobId, code);
            } else {
                res = new JSONObject();
                res.put("error", "Unknown language");
            }
        } catch (Throwable t) {
            res = new JSONObject();
            try {
                res.put("error", "Ошибка запуска: " + t);
            } catch (Exception ignored) {}
        }
        try {
            res.put("ms", System.currentTimeMillis() - started);
            if (!res.has("timedOut")) res.put("timedOut", false);
            if (!res.has("exitCode")) res.put("exitCode", -1);
        } catch (Exception ignored) {}
        return res.toString();
    }

    private static JSONObject runPython(Context ctx, String code, String stdin) throws Exception {
        if (!Python.isStarted()) {
            Python.start(new AndroidPlatform(ctx.getApplicationContext()));
        }
        Python py = Python.getInstance();
        PyObject out = py.getModule("runner").callAttr("run", code, stdin);
        return new JSONObject(out.toString());
    }

    private static JSONObject runLuau(Context ctx, String jobId, String code) throws Exception {
        File exe = new File(ctx.getApplicationInfo().nativeLibraryDir, "libluau.so");
        File dir = new File(ctx.getCacheDir(), "run");
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IllegalStateException("Cannot create " + dir);
        }
        File file = new File(dir, "main.luau");
        try (Writer w = new OutputStreamWriter(new FileOutputStream(file), StandardCharsets.UTF_8)) {
            w.write(code);
        }

        ProcessBuilder pb = new ProcessBuilder(exe.getAbsolutePath(), file.getAbsolutePath());
        pb.directory(dir);
        Map<String, String> env = pb.environment();
        env.clear();
        env.put("HOME", dir.getAbsolutePath());
        env.put("LANG", "C.UTF-8");
        env.put("LC_ALL", "C.UTF-8");

        Process p = pb.start();
        PROCS.put(jobId, p);
        // Luau CLI does not read stdin: close it so the REPL exits after the script.
        try {
            p.getOutputStream().close();
        } catch (Exception ignored) {}

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ByteArrayOutputStream err = new ByteArrayOutputStream();
        Thread t1 = new Thread(() -> pump(p.getInputStream(), out));
        Thread t2 = new Thread(() -> pump(p.getErrorStream(), err));
        t1.start();
        t2.start();

        boolean finished = p.waitFor(TIMEOUT_MS, TimeUnit.MILLISECONDS);
        if (!finished) p.destroyForcibly();
        t1.join(1000);
        t2.join(1000);
        PROCS.remove(jobId);

        JSONObject res = new JSONObject();
        res.put("stdout", out.toString("UTF-8"));
        res.put("stderr", err.toString("UTF-8"));
        res.put("exitCode", finished ? p.exitValue() : -1);
        res.put("timedOut", !finished);
        if (!finished) {
            res.put("stderr", res.getString("stderr")
                    + "\n[Прервано: превышен лимит " + (TIMEOUT_MS / 1000) + " с]");
        }
        return res;
    }

    private static void pump(InputStream in, ByteArrayOutputStream sink) {
        byte[] buf = new byte[4096];
        try {
            int n;
            while ((n = in.read(buf)) > 0) {
                synchronized (sink) {
                    if (sink.size() < MAX_OUTPUT) {
                        sink.write(buf, 0, Math.min(n, MAX_OUTPUT - sink.size()));
                    }
                }
            }
        } catch (Exception ignored) {}
    }
}
