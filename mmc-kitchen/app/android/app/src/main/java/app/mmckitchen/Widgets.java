package app.mmckitchen;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.net.Uri;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Shared widget rendering. The web app writes one JSON payload; each widget draws its part of it. */
public final class Widgets {
    static final String PREFS = "mmck_widgets";
    static final String KEY = "payload";

    private Widgets() {}

    static JSONObject data(Context c) {
        try { return new JSONObject(c.getSharedPreferences(PREFS, 0).getString(KEY, "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static boolean stale(JSONObject d) {
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        return !today.equals(d.optString("date", ""));
    }

    static PendingIntent link(Context c, String path, int req) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("mmck://" + path), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Class<?> k : new Class<?>[] { TodayWidget.class, QuickAddWidget.class, WeightWidget.class, NextMealWidget.class }) {
            int[] ids = m.getAppWidgetIds(new ComponentName(c, k));
            for (int id : ids) render(c, m, id, k);
        }
    }

    static void render(Context c, AppWidgetManager m, int id, Class<?> k) {
        JSONObject d = data(c);
        RemoteViews v;
        if (k == TodayWidget.class) v = today(c, d);
        else if (k == QuickAddWidget.class) v = quick(c);
        else if (k == WeightWidget.class) v = weight(c, d);
        else v = next(c, d);
        m.updateAppWidget(id, v);
    }

    static RemoteViews today(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_today);
        boolean empty = !d.has("goal");
        boolean old = !empty && stale(d);
        String unit = d.optString("unit", "kcal");
        if (empty || old) {
            v.setTextViewText(R.id.w_remaining, empty ? "Open" : "New day");
            v.setTextViewText(R.id.w_remaining_label, empty ? "the app to start" : "open the app to update");
            v.setTextViewText(R.id.w_line, "");
            v.setTextViewText(R.id.w_macros, "");
            v.setProgressBar(R.id.w_bar, 100, 0, false);
        } else {
            boolean over = d.optBoolean("over");
            v.setTextViewText(R.id.w_remaining, d.optString("remaining").replace("-", ""));
            v.setTextViewText(R.id.w_remaining_label, unit + (over ? " over" : " left"));
            v.setTextColor(R.id.w_remaining, c.getColor(over ? R.color.w_over : R.color.w_ink));
            v.setTextViewText(R.id.w_line, "Goal " + d.optString("goal") + "   Food " + d.optString("food") + "   Exercise " + d.optString("exercise"));
            v.setTextViewText(R.id.w_macros, "Protein " + d.optInt("protein") + "/" + d.optInt("proteinT") + " g   Fibre " + d.optInt("fibre") + "/" + d.optInt("fibreT")
                + " g   Sat fat " + d.optDouble("sat") + "/" + d.optInt("satT") + " g");
            v.setProgressBar(R.id.w_bar, 1000, (int) Math.round(d.optDouble("frac") * 1000), false);
        }
        v.setOnClickPendingIntent(R.id.w_root, link(c, "today", 1));
        v.setOnClickPendingIntent(R.id.w_add, link(c, "add/today/now", 2));
        v.setOnClickPendingIntent(R.id.w_weigh, link(c, "weigh", 3));
        return v;
    }

    static RemoteViews quick(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_quick);
        v.setOnClickPendingIntent(R.id.q_b, link(c, "add/today/0", 10));
        v.setOnClickPendingIntent(R.id.q_l, link(c, "add/today/1", 11));
        v.setOnClickPendingIntent(R.id.q_d, link(c, "add/today/2", 12));
        v.setOnClickPendingIntent(R.id.q_s, link(c, "add/today/3", 13));
        v.setOnClickPendingIntent(R.id.q_scan, link(c, "add/today/now/scan", 14));
        return v;
    }

    static RemoteViews weight(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_weight);
        String t = d.optString("trend", "");
        v.setTextViewText(R.id.wt_trend, t.isEmpty() || "null".equals(t) ? "No data" : t + " kg");
        v.setTextViewText(R.id.wt_rate, d.optString("rate", "Weigh in daily"));
        JSONArray ws = d.optJSONArray("weights");
        if (ws != null && ws.length() > 2) {
            v.setImageViewBitmap(R.id.wt_spark, spark(c, ws));
            v.setViewVisibility(R.id.wt_spark, View.VISIBLE);
        } else v.setViewVisibility(R.id.wt_spark, View.GONE);
        v.setOnClickPendingIntent(R.id.wt_root, link(c, "progress/weight", 20));
        v.setOnClickPendingIntent(R.id.wt_weigh, link(c, "weigh", 21));
        return v;
    }

    static RemoteViews next(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_next);
        String n = d.optString("next", "");
        boolean has = !n.isEmpty() && !"null".equals(n) && !stale(d);
        v.setTextViewText(R.id.n_text, has ? n : "Nothing planned left today");
        v.setOnClickPendingIntent(R.id.n_root, link(c, has ? "today" : "kitchen", 30));
        return v;
    }

    /** Small line of the last 30 weigh-ins, drawn to a bitmap because widgets cannot host custom views. */
    static Bitmap spark(Context c, JSONArray ws) {
        int w = dp(c, 140), h = dp(c, 40);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        double lo = Double.MAX_VALUE, hi = -Double.MAX_VALUE;
        for (int i = 0; i < ws.length(); i++) { double x = ws.optDouble(i); lo = Math.min(lo, x); hi = Math.max(hi, x); }
        if (hi - lo < 0.5) { hi += 0.25; lo -= 0.25; }
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(dp(c, 2));
        p.setColor(c.getColor(R.color.w_series));
        Path path = new Path();
        int pad = dp(c, 3);
        for (int i = 0; i < ws.length(); i++) {
            float x = pad + (w - 2f * pad) * i / (ws.length() - 1);
            float y = (float) (pad + (h - 2f * pad) * (1 - (ws.optDouble(i) - lo) / (hi - lo)));
            if (i == 0) path.moveTo(x, y); else path.lineTo(x, y);
        }
        cv.drawPath(path, p);
        return b;
    }

    static int dp(Context c, int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics());
    }
}
