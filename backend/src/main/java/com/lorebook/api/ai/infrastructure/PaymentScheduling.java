package com.lorebook.api.ai.infrastructure;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
class PaymentScheduling {
    @Bean
    Clock paymentClock() {
        return Clock.systemUTC();
    }
}
