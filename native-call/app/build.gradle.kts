plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.er4.call"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.er4.call"
        minSdk = 26
        targetSdk = 34
        versionCode = (System.getenv("ER4_CALL_VERSION_CODE") ?: "1").toInt()
        versionName = System.getenv("ER4_CALL_VERSION_NAME") ?: "0.1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true }
    composeOptions { kotlinCompilerExtensionVersion = "1.5.14" }

    signingConfigs {
        create("release") {
            val store = System.getenv("ER4_KEYSTORE_PATH")
            if (store != null && java.io.File(store).exists()) {
                storeFile = java.io.File(store)
                storePassword = System.getenv("ER4_STORE_PASSWORD")
                keyAlias = System.getenv("ER4_KEY_ALIAS") ?: "er4"
                keyPassword = System.getenv("ER4_KEY_PASSWORD")
            }
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-compose:1.9.2")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.5")
    implementation(platform("androidx.compose:compose-bom:2024.09.02"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui-tooling-preview")
    // LiveKit: the Android SDK (rooms, tracks) + the Compose UI components
    implementation("io.livekit:livekit-android:2.5.0")
    implementation("io.livekit:livekit-android-compose-components:2.5.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
}
