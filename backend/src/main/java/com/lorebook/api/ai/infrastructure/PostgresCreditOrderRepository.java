package com.lorebook.api.ai.infrastructure;

import com.lorebook.api.ai.application.CreditOrderRepository;
import com.lorebook.api.ai.domain.CreditPurchase.Order;
import com.lorebook.api.ai.domain.CreditPurchase.Package;
import com.lorebook.api.ai.domain.CreditPurchase.PurchaseDay;
import com.lorebook.api.ai.domain.CreditPurchase.Status;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class PostgresCreditOrderRepository implements CreditOrderRepository {
    private static final String ORDER_SELECT = """
            SELECT o.*, p.code AS package_code, p.name AS package_name
            FROM lorebook.credit_orders o JOIN lorebook.credit_packages p ON p.id = o.package_id
            """;
    private final JdbcClient jdbc;

    PostgresCreditOrderRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Package> packages(boolean activeOnly) {
        return jdbc.sql("""
                SELECT * FROM lorebook.credit_packages
                WHERE active OR NOT :activeOnly
                ORDER BY credits, code
                """).param("activeOnly", activeOnly).query(PostgresCreditOrderRepository::pack).list();
    }

    @Override
    public Optional<Package> findPackage(String code) {
        return jdbc.sql("SELECT * FROM lorebook.credit_packages WHERE code = :code FOR SHARE").param("code", code)
                .query(PostgresCreditOrderRepository::pack).optional();
    }

    @Override
    public Optional<Package> setPackageActive(String code, boolean active) {
        return jdbc.sql("""
                UPDATE lorebook.credit_packages SET active = :active WHERE code = :code RETURNING *
                """).param("active", active).param("code", code).query(PostgresCreditOrderRepository::pack).optional();
    }

    @Override
    public Optional<Order> find(UUID id) {
        return jdbc.sql(ORDER_SELECT + "WHERE o.id = :id").param("id", id)
                .query(PostgresCreditOrderRepository::order).optional();
    }

    @Override
    public Optional<Order> findByProvider(String reference) {
        return jdbc.sql(ORDER_SELECT + "WHERE o.provider_reference = :reference").param("reference", reference)
                .query(PostgresCreditOrderRepository::order).optional();
    }

    @Override
    public boolean insert(Order order) {
        return jdbc.sql("""
                INSERT INTO lorebook.credit_orders (id, user_id, package_id, credits, price_cents, status,
                    payment_method, simulate_decline, created_at, expires_at)
                VALUES (:id, :user, :package, :credits, :price, 'PENDING', :method, :decline, :created, :expires)
                ON CONFLICT (id) DO NOTHING
                """).param("id", order.id()).param("user", order.userId()).param("package", order.packageId())
                .param("credits", order.credits()).param("price", order.priceCents()).param("method", order.paymentMethod())
                .param("decline", order.simulateDecline()).param("created", databaseTime(order.createdAt()))
                .param("expires", databaseTime(order.expiresAt())).update() == 1;
    }

    @Override
    public void attachCharge(UUID id, String reference) {
        jdbc.sql("UPDATE lorebook.credit_orders SET provider_reference = :reference WHERE id = :id")
                .param("id", id).param("reference", reference).update();
    }

    @Override
    public long paidDuring(UUID user, PurchaseDay day) {
        return jdbc.sql("""
                SELECT count(*) FROM lorebook.credit_orders
                WHERE user_id = :user AND status = 'PAID' AND paid_at >= :start AND paid_at < :end
                """).param("user", user).param("start", databaseTime(day.start())).param("end", databaseTime(day.end()))
                .query(Long.class).single();
    }

    @Override
    public boolean settle(UUID id, Status status, Instant now) {
        return jdbc.sql("""
                UPDATE lorebook.credit_orders SET status = :status,
                    paid_at = CASE WHEN :status = 'PAID' THEN :finished ELSE NULL END
                WHERE id = :id AND status = 'PENDING'
                """).param("status", status.name()).param("finished", databaseTime(now)).param("id", id).update() == 1;
    }

    @Override
    public void grantPurchase(Order order, Instant now) {
        jdbc.sql("""
                INSERT INTO lorebook.ai_credit_grants (id, user_id, credits, reason, created_at, source, order_id)
                VALUES (gen_random_uuid(), :user, :credits, :package_name, :finished, 'PURCHASE', :id)
                """).param("user", order.userId()).param("credits", order.credits()).param("package_name", order.packageName())
                .param("finished", databaseTime(now)).param("id", order.id()).update();
    }

    @Override
    public List<Order> simulatedDue(String method, Instant readyBefore, Instant now) {
        return jdbc.sql(ORDER_SELECT + """
                WHERE o.status = 'PENDING' AND o.payment_method = :method
                  AND o.created_at <= :ready AND o.expires_at > :now AND o.provider_reference IS NOT NULL
                ORDER BY o.created_at, o.id LIMIT 100
                """).param("method", method).param("ready", databaseTime(readyBefore)).param("now", databaseTime(now))
                .query(PostgresCreditOrderRepository::order).list();
    }

    @Override
    public void expireDue(Instant now) {
        jdbc.sql("UPDATE lorebook.credit_orders SET status = 'EXPIRED' WHERE status = 'PENDING' AND expires_at <= :now")
                .param("now", databaseTime(now)).update();
    }

    private static Package pack(ResultSet row, int index) throws SQLException {
        return new Package(row.getObject("id", UUID.class), row.getString("code"), row.getString("name"),
                row.getInt("credits"), row.getInt("price_cents"), row.getBoolean("active"), row.getBoolean("featured"));
    }

    private static Order order(ResultSet row, int index) throws SQLException {
        OffsetDateTime paidAt = row.getObject("paid_at", OffsetDateTime.class);
        return new Order(row.getObject("id", UUID.class), row.getObject("user_id", UUID.class),
                row.getObject("package_id", UUID.class), row.getString("package_code"), row.getString("package_name"),
                row.getInt("credits"), row.getInt("price_cents"), Status.valueOf(row.getString("status")),
                row.getString("payment_method"), row.getBoolean("simulate_decline"), row.getString("provider_reference"),
                row.getObject("created_at", OffsetDateTime.class).toInstant(), paidAt == null ? null : paidAt.toInstant(),
                row.getObject("expires_at", OffsetDateTime.class).toInstant());
    }

    private static OffsetDateTime databaseTime(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }
}
