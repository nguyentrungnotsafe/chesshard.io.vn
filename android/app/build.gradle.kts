import java.net.URI

plugins {
    id("com.android.application")
}

val rawAppUrl = (project.findProperty("appUrl") as String?)?.trim()
    ?.takeIf { it.isNotEmpty() }
    ?: "https://nguyentrungnotsafe.github.io/chesshard.io.vn/"

val appUrl = if (rawAppUrl.endsWith("/")) rawAppUrl else "$rawAppUrl/"
val parsedUri = URI(appUrl)
val appHost = parsedUri.host ?: "nguyentrungnotsafe.github.io"
val appPathPrefix = parsedUri.path?.takeIf { it.isNotEmpty() } ?: "/"

val customVersionCode = (project.findProperty("versionCode") as String?)?.toIntOrNull() ?: 1
val customVersionName = (project.findProperty("versionName") as String?)?.trim()
    ?.takeIf { it.isNotEmpty() }
    ?: "1.0.0"

val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")?.takeIf { it.isNotBlank() }
val keystorePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val keyAliasEnv = System.getenv("ANDROID_KEY_ALIAS")
val keyPasswordEnv = System.getenv("ANDROID_KEY_PASSWORD")
val hasReleaseSigning = keystorePath != null &&
    !keystorePassword.isNullOrBlank() &&
    !keyAliasEnv.isNullOrBlank() &&
    !keyPasswordEnv.isNullOrBlank() &&
    file(keystorePath).exists()

android {
    namespace = "vn.io.chesshard.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "vn.io.chesshard.app"
        minSdk = 21
        targetSdk = 35
        versionCode = customVersionCode
        versionName = customVersionName

        resValue("string", "launch_url", appUrl)
        resValue("string", "app_host", appHost)

        manifestPlaceholders["appHost"] = appHost
        manifestPlaceholders["appPathPrefix"] = appPathPrefix
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(keystorePath!!)
                storePassword = keystorePassword
                keyAlias = keyAliasEnv
                keyPassword = keyPasswordEnv
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
        debug {
            applicationIdSuffix = ""
            isDebuggable = true
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
    }

    packaging {
        resources {
            excludes += setOf("/META-INF/{AL2.0,LGPL2.1}")
        }
    }
}

configurations.all {
    resolutionStrategy {
        force(
            "androidx.browser:browser:1.8.0",
            "org.jetbrains.kotlin:kotlin-stdlib:1.8.22",
            "org.jetbrains.kotlin:kotlin-stdlib-jdk7:1.8.22",
            "org.jetbrains.kotlin:kotlin-stdlib-jdk8:1.8.22",
        )
    }
}

dependencies {
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.8.22"))
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
}

