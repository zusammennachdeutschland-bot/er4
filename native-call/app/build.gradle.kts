import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.er4.call"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.er4.call"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("ER4_CALL_VERSION_CODE") ?: "1").toInt()
        versionName = System.getenv("ER4_CALL_VERSION_NAME") ?: "0.1.0"
    }

    signingConfigs {
        create("release") {
            val store = System.getenv("ER4_KEYSTORE_PATH")
            if (store != null && File(store).exists()) {
                storeFile = File(store)
                storePassword = System.getenv("ER4_STORE_PASSWORD")
                keyAlias = System.getenv("ER4_KEY_ALIAS") ?: "er4call"
                keyPassword = System.getenv("ER4_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
        debug {
            signingConfig = signingConfigs.findByName("release")
        }
    }

    // WebRTC ships every ABI; one APK per ABI keeps each download under the host's file limit
    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "armeabi-v7a")
            isUniversalApk = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("io.livekit:livekit-android:2.18.2")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
