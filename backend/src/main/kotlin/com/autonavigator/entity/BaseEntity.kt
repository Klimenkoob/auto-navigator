package com.autonavigator.entity

import jakarta.persistence.Column
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.MappedSuperclass
import org.hibernate.proxy.HibernateProxy
import java.util.*

/**
 * Base entity with UUID primary key.
 *
 * Follows Hibernate best practices:
 * - NOT a data class (data classes are final, generate equals/hashCode by all fields)
 * - equals/hashCode based on ID only, with proxy-safe class comparison
 * - hashCode is constant (31) so it doesn't change before/after flush
 * - toString only prints class name + id (no lazy field access)
 *
 * @see <a href="https://habr.com/ru/companies/domclick/articles/505860/">Best practices</a>
 */
@MappedSuperclass
abstract class BaseEntity {

    @Id
    @Column(updatable = false)
    var id: UUID = UUID.randomUUID()

    override fun equals(other: Any?): Boolean {
        if (other == null) return false
        if (this === other) return true
        // Proxy-safe: get the real class behind Hibernate proxy
        val thisClass = if (this is HibernateProxy) {
            this.hibernateLazyInitializer.persistentClass
        } else {
            this.javaClass
        }
        val otherClass = if (other is HibernateProxy) {
            other.hibernateLazyInitializer.persistentClass
        } else {
            other.javaClass
        }
        if (thisClass != otherClass) return false
        other as BaseEntity
        // Transient entities (id == null) are never equal to anything
        return this.id == other.id
    }

    /**
     * Constant hashCode so that it remains the same before and after persist/flush.
     * This is critical for correct behavior in HashSet/HashMap.
     */
    override fun hashCode(): Int = 31

    override fun toString(): String = "${this.javaClass.simpleName}(id=$id)"
}
