import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("rust")
}

val tauriProperties = Properties().apply {
    val propFile = file("tauri.properties")
    if (propFile.exists()) {
        propFile.inputStream().use { load(it) }
    }
}

// Release signing material lives outside the repository, in ~/Keys/ShelfSync
// (override with SHELFSYNC_KEYS_DIR), so it survives deleting the checkout. A
// keystore.properties beside this file is still honored as a fallback.
val keysDir = File(
    System.getenv("SHELFSYNC_KEYS_DIR") ?: "${System.getProperty("user.home")}/Keys/ShelfSync"
)
val keystorePropertiesFile = listOf(File(keysDir, "keystore.properties"), file("keystore.properties"))
    .firstOrNull { it.exists() }
val keystoreProperties = Properties().apply {
    keystorePropertiesFile?.inputStream()?.use { load(it) }
}

android {
    compileSdk = 36
    namespace = "com.jdluu.shelfsync"
    defaultConfig {
        manifestPlaceholders["usesCleartextTraffic"] = "true"
        applicationId = "com.jdluu.shelfsync"
        minSdk = 24
        targetSdk = 36
        versionCode = tauriProperties.getProperty("tauri.android.versionCode", "1").toInt()
        versionName = tauriProperties.getProperty("tauri.android.versionName", "1.0")
    }
    signingConfigs {
        create("release") {
            val keystorePath = System.getenv("SHELF_KEYSTORE_PATH") 
                ?: keystoreProperties.getProperty("shelfsync.keystore.path")
                ?: tauriProperties.getProperty("shelfsync.keystore.path")
            val keystorePassword = System.getenv("SHELF_KEYSTORE_PASSWORD") 
                ?: keystoreProperties.getProperty("shelfsync.keystore.password")
                ?: tauriProperties.getProperty("shelfsync.keystore.password")
            val keyAliasStr = System.getenv("SHELF_KEY_ALIAS") 
                ?: keystoreProperties.getProperty("shelfsync.key.alias")
                ?: tauriProperties.getProperty("shelfsync.key.alias")
            val keyPasswordStr = System.getenv("SHELF_KEY_PASSWORD") 
                ?: keystoreProperties.getProperty("shelfsync.key.password")
                ?: tauriProperties.getProperty("shelfsync.key.password")

            if (keystorePath != null) {
                // A relative path is relative to the properties file that named it.
                val base = keystorePropertiesFile?.parentFile ?: projectDir
                storeFile = File(keystorePath).let { if (it.isAbsolute) it else File(base, keystorePath) }
                storePassword = keystorePassword
                keyAlias = keyAliasStr
                keyPassword = keyPasswordStr
            }
        }
    }

    buildTypes {
        getByName("debug") {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            isDebuggable = true
            isJniDebuggable = true
            isMinifyEnabled = false
            packaging {                jniLibs.keepDebugSymbols.add("*/arm64-v8a/*.so")
                jniLibs.keepDebugSymbols.add("*/armeabi-v7a/*.so")
                jniLibs.keepDebugSymbols.add("*/x86/*.so")
                jniLibs.keepDebugSymbols.add("*/x86_64/*.so")
            }
        }
        getByName("release") {
            manifestPlaceholders["usesCleartextTraffic"] = "true"
            isMinifyEnabled = true
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(
                *fileTree(".") { include("**/*.pro") }
                    .plus(getDefaultProguardFile("proguard-android-optimize.txt"))
                    .toList().toTypedArray()
            )
        }
    }
    kotlinOptions {
        jvmTarget = "1.8"
    }
    buildFeatures {
        buildConfig = true
    }
}

rust {
    rootDirRel = "../../../"
}

dependencies {
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("com.google.android.material:material:1.12.0")
    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.1.4")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.0")
}

apply(from = "tauri.build.gradle.kts")