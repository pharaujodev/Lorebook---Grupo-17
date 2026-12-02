package com.lorebook.api.ai.application;

import com.lorebook.api.ai.domain.CreditPurchase.Order;
import com.lorebook.api.ai.domain.CreditPurchase.Package;
import com.lorebook.api.ai.domain.CreditPurchase.PurchaseDay;
import com.lorebook.api.ai.domain.CreditPurchase.Status;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CreditOrderRepository {
    List<Package> packages(boolean activeOnly);
    Optional<Package> findPackage(String code);
    Optional<Package> setPackageActive(String code, boolean active);
    Optional<Order> find(UUID id);
    Optional<Order> findByProvider(String reference);
    boolean insert(Order order);
    void attachCharge(UUID id, String reference);
    long paidDuring(UUID user, PurchaseDay day);
    boolean settle(UUID id, Status status, Instant now);
    void grantPurchase(Order order, Instant now);
    List<Order> simulatedDue(String method, Instant readyBefore, Instant now);
    void expireDue(Instant now);
}
