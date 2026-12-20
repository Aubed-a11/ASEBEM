# Image unique pour tous les modules : docker build --build-arg MODULE=services/member-service -t asebem/member-service .
FROM maven:3.10.2-eclipse-temurin-27 AS build
ARG MODULE
WORKDIR /src
COPY pom.xml .
COPY platform platform
COPY services services
RUN --mount=type=cache,target=/root/.m2 mvn -B -q -pl ${MODULE} -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine
ARG MODULE
RUN addgroup -S asebem && adduser -S asebem -G asebem
WORKDIR /app
COPY --from=build /src/${MODULE}/target/*.jar app.jar
USER asebem
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=180s --retries=8 CMD wget -qO- http://localhost:${SERVER_PORT:-8080}/actuator/health || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-XX:+UseZGC", "-jar", "app.jar"]
