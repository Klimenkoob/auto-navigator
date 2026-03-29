package com.autonavigator

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.context.properties.ConfigurationPropertiesScan
import org.springframework.boot.runApplication
import org.springframework.scheduling.annotation.EnableScheduling

@SpringBootApplication
@ConfigurationPropertiesScan
class AutoNavigatorApplication

fun main(args: Array<String>) {
    runApplication<AutoNavigatorApplication>(*args)
}
