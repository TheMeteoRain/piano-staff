# NativeScript Android build: the JDK, SDK packages and CLI apps/mobile uses
FROM node:26.12.1-slim
# the same first layer in every node-based build image, so it is shared
RUN npm install -g pnpm@12.15.0 && pnpm config set --global store-dir /pnpm/store
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl unzip rsync \
  && rm -rf /var/lib/apt/lists/*
RUN npm install -g nativescript@9.1.2
COPY --from=eclipse-temurin:21.0.13_9-jdk /opt/java/openjdk /opt/java/openjdk
ENV JAVA_HOME=/opt/java/openjdk ANDROID_HOME=/opt/android-sdk
ENV PATH=$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH
RUN curl -fsSL -o /tmp/tools.zip https://dl.google.com/android/repository/commandlinetools-linux-15859902_latest.zip \
  && echo '040d3996a65543d22ec4bf73e4c37aa37a8d4af4  /tmp/tools.zip' | sha1sum -c \
  && mkdir -p $ANDROID_HOME/cmdline-tools \
  && unzip -q /tmp/tools.zip -d $ANDROID_HOME/cmdline-tools \
  && mv $ANDROID_HOME/cmdline-tools/cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
  && rm /tmp/tools.zip
# 36: compileSdk and buildTools in apps/mobile/App_Resources/Android/app.gradle;
# 35: what the NativeScript plugins are built with
RUN yes | sdkmanager --licenses >/dev/null \
  && sdkmanager "platform-tools" \
    "platforms;android-36" "build-tools;36.0.0" \
    "platforms;android-35" "build-tools;35.0.1"
RUN ns usage-reporting disable && ns error-reporting disable
# the CLI's check also wants the emulator, which a build doesn't use
ENV NS_SKIP_ENV_CHECK=1
