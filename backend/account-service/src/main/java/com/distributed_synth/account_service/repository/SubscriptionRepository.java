package com.distributed_synth.account_service.repository;

import com.distributed_synth.account_service.entity.Subscription;
import com.distributed_synth.common_library.enums.SubscriptionStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.Optional;
import java.util.Set;

public interface SubscriptionRepository extends JpaRepository<Subscription, Long> {

    /*
    * Get the current active subscription
    * */
    Optional<Subscription> findByUserIdAndStatusIn(Long userId, Set<SubscriptionStatus> statusSet);

    boolean existsByStripeSubscriptionId(String subscriptionId);

    Optional<Subscription> findByStripeSubscriptionId(String gatewaySubscriptionId);

    Optional<Subscription> findFirstByUserIdAndStatusInOrderByPlanIdDescCreatedAtDesc(
            Long userId, Collection<SubscriptionStatus> statuses);
}
