# Keep TWA LauncherActivity and browser helper classes intact during R8 minification
-keep class com.google.androidbrowserhelper.** { *; }
-keep class androidx.browser.** { *; }
