package store.karthiktraders.jyotisha;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * Home-screen widget: today's weekday, Tithi, Nakshatra, sunrise/sunset and Rahu Kalam for the user's city.
 * The page saves the city and the names in the user's language (PanchangWidgetPlugin.configure); the widget
 * fetches the day from the server itself, so it stays current without opening the app. A tap opens Panchang.
 */
public class PanchangWidget extends AppWidgetProvider {
    static final String PREFS = "jyotisha_widget";
    static final String KEY_CONFIG = "config";
    private static final String KEY_CACHE = "cache";        // {"date","place","day"} of the last good fetch
    private static final String ENDPOINT = "https://jyotisha.karthiktraders.store/api/day-panchang";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        final PendingResult pending = goAsync();
        final Context app = context.getApplicationContext();
        new Thread(() -> {
            try { refresh(app); } catch (Throwable ignored) { /* never crash the launcher's broadcast */ }
            finally { pending.finish(); }
        }).start();
    }

    /** Ask every placed widget to redraw (called after the page changes the city or language). */
    static void requestUpdate(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PanchangWidget.class));
        if (ids == null || ids.length == 0) return;
        Intent intent = new Intent(context, PanchangWidget.class);
        intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        context.sendBroadcast(intent);
    }

    private static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PanchangWidget.class));
        if (ids == null || ids.length == 0) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONObject config = parse(prefs.getString(KEY_CONFIG, null));
        RemoteViews views;
        if (config == null || config.optString("place", "").isEmpty()) {
            views = message(context, "Jyotirmaya", "Open the app once to show today's Panchang here.");
        } else {
            String place = config.optString("place");
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            JSONObject day = fetch(today, place);
            if (day != null) {
                JSONObject cache = new JSONObject();
                try { cache.put("date", today); cache.put("place", place); cache.put("day", day); } catch (Exception ignored) { }
                prefs.edit().putString(KEY_CACHE, cache.toString()).apply();
            } else {
                JSONObject cache = parse(prefs.getString(KEY_CACHE, null));
                if (cache != null && today.equals(cache.optString("date")) && place.equals(cache.optString("place"))) day = cache.optJSONObject("day");
            }
            views = day != null ? dayViews(context, config, day, today)
                    : message(context, config.optString("title", "Jyotirmaya"), config.optString("offline", "Connect to the internet to load today's Panchang."));
        }
        for (int id : ids) manager.updateAppWidget(id, views);
    }

    private static JSONObject fetch(String date, String place) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(ENDPOINT).openConnection();
            connection.setRequestMethod("POST");
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(20000);
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            JSONObject payload = new JSONObject();
            payload.put("date", date);
            payload.put("place", place);
            try (OutputStream out = connection.getOutputStream()) { out.write(payload.toString().getBytes(StandardCharsets.UTF_8)); }
            if (connection.getResponseCode() != 200) return null;
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            try (InputStream in = connection.getInputStream()) {
                byte[] chunk = new byte[8192];
                int read;
                while ((read = in.read(chunk)) != -1) buffer.write(chunk, 0, read);
            }
            JSONObject body = new JSONObject(new String(buffer.toByteArray(), StandardCharsets.UTF_8));
            return body.optJSONObject("day");
        } catch (Exception error) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static RemoteViews dayViews(Context context, JSONObject config, JSONObject day, String today) {
        RemoteViews views = base(context);
        JSONObject labels = config.optJSONObject("labels");
        if (labels == null) labels = new JSONObject();
        String now = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US).format(new Date());
        int weekday = Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1;   // 0 = Sunday
        String head = name(config.optJSONArray("weekdays"), weekday, "") + " · " + config.optString("place").split(",")[0];
        JSONObject tithi = current(day.optJSONArray("tithi"), now);
        JSONObject star = current(day.optJSONArray("nakshatra"), now);
        String tithiLine = tithi == null ? "" : name(config.optJSONArray("tithis"), tithi.optInt("index") - 1, "Tithi " + tithi.optInt("index"))
                + until(labels, tithi.optString("ends_at"), today);
        String starLine = star == null ? "" : name(config.optJSONArray("nakshatras"), star.optInt("index") - 1, "Nakshatra " + star.optInt("index"))
                + until(labels, star.optString("ends_at"), today);
        String sun = "☀ " + clock(day.optString("sunrise")) + "  ☾ " + clock(day.optString("sunset"));
        JSONObject timings = day.optJSONObject("timings");
        JSONArray rahu = timings == null ? null : timings.optJSONArray("rahu_kalam");
        String rahuLine = rahu == null || rahu.length() < 2 ? "" : labels.optString("rahu", "Rahu Kalam") + " " + clock(rahu.optString(0)) + "–" + clock(rahu.optString(1));
        String special = specialTitle(config.optJSONObject("specials"), day.optJSONObject("daily_special"));
        views.setTextViewText(R.id.widget_special, special.isEmpty() ? "" : "🔱 " + special);
        views.setViewVisibility(R.id.widget_special, special.isEmpty() ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_title, head);
        views.setTextViewText(R.id.widget_line1, "🌙 " + tithiLine);
        views.setTextViewText(R.id.widget_line2, "✨ " + starLine);
        views.setTextViewText(R.id.widget_line3, sun);
        views.setTextViewText(R.id.widget_line4, rahuLine);
        return views;
    }

    /** Today's special day (Ekadashi, Pradosham, Shivaratri...) in the user's language, or "" on an ordinary day. */
    private static String specialTitle(JSONObject specials, JSONObject raw) {
        if (specials == null || raw == null || !raw.optBoolean("is_special")) return "";
        String key = raw.optString("key", "");
        JSONObject ekadashi = specials.optJSONObject("ekadashi");
        String nameKey = raw.optString("name_key", "");
        if ("ekadashi".equals(key) && ekadashi != null && !nameKey.isEmpty() && ekadashi.has(nameKey)) return ekadashi.optString(nameKey, "");
        JSONObject titles = specials.optJSONObject("titles");
        return titles == null ? "" : titles.optString(key, "");
    }

    private static RemoteViews message(Context context, String title, String text) {
        RemoteViews views = base(context);
        views.setViewVisibility(R.id.widget_special, View.GONE);
        views.setTextViewText(R.id.widget_title, title);
        views.setTextViewText(R.id.widget_line1, text);
        views.setTextViewText(R.id.widget_line2, "");
        views.setTextViewText(R.id.widget_line3, "");
        views.setTextViewText(R.id.widget_line4, "");
        return views;
    }

    private static RemoteViews base(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_panchang);
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        open.putExtra(ShortcutsPlugin.EXTRA_PAGE, "panchang");
        PendingIntent tap = PendingIntent.getActivity(context, 7995, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, tap);
        return views;
    }

    /** The span covering ``now`` (spans are "yyyy-MM-ddTHH:mm" local to the city), else the first one. */
    private static JSONObject current(JSONArray spans, String now) {
        if (spans == null || spans.length() == 0) return null;
        for (int i = 0; i < spans.length(); i++) {
            JSONObject span = spans.optJSONObject(i);
            if (span != null && span.optString("starts_at").compareTo(now) <= 0 && now.compareTo(span.optString("ends_at")) < 0) return span;
        }
        return spans.optJSONObject(0);
    }

    private static String until(JSONObject labels, String endsAt, String today) {
        if (endsAt == null || endsAt.length() < 16) return "";
        String text = " · " + labels.optString("until", "till") + " " + clock(endsAt);
        if (!endsAt.startsWith(today)) text += " " + labels.optString("tomorrow", "(next day)");
        return text;
    }

    private static String clock(String iso) {
        if (iso == null || iso.length() < 16) return "";
        try {
            int hour = Integer.parseInt(iso.substring(11, 13));
            String minute = iso.substring(14, 16);
            String half = hour < 12 ? "AM" : "PM";
            int twelve = hour % 12 == 0 ? 12 : hour % 12;
            return twelve + ":" + minute + " " + half;
        } catch (NumberFormatException error) {
            return "";
        }
    }

    private static String name(JSONArray names, int index, String fallback) {
        if (names == null || index < 0 || index >= names.length()) return fallback;
        String value = names.optString(index, "");
        return value.isEmpty() ? fallback : value;
    }

    private static JSONObject parse(String text) {
        if (text == null) return null;
        try { return new JSONObject(text); } catch (Exception error) { return null; }
    }
}
