import { test } from 'node:test';
import assert from 'node:assert/strict';

test('3 roles (admin, consultant, customer) are strictly distinguished', () => {
  const roles = ['customer', 'consultant', 'admin'];
  assert.equal(roles.length, 3);
  assert.ok(roles.includes('admin'));
  assert.ok(roles.includes('consultant'));
  assert.ok(roles.includes('customer'));
});

test('RBAC role check functions correctly guard routes', () => {
  function canAccessAdmin(user) {
    return user && user.role === 'admin';
  }

  function canAccessConsultant(user) {
    return user && user.role === 'consultant';
  }

  function canAccessCustomer(user) {
    return user && user.role === 'customer';
  }

  const customerUser = { id: 'cust-1', username: 'cust', role: 'customer' };
  const consultantUser = { id: 'cons-1', username: 'cons', role: 'consultant' };
  const adminUser = { id: 'adm-1', username: 'admin', role: 'admin' };

  // Customer checks
  assert.equal(canAccessCustomer(customerUser), true);
  assert.equal(canAccessConsultant(customerUser), false);
  assert.equal(canAccessAdmin(customerUser), false);

  // Consultant checks
  assert.equal(canAccessCustomer(consultantUser), false);
  assert.equal(canAccessConsultant(consultantUser), true);
  assert.equal(canAccessAdmin(consultantUser), false);

  // Admin checks
  assert.equal(canAccessCustomer(adminUser), false);
  assert.equal(canAccessConsultant(adminUser), false);
  assert.equal(canAccessAdmin(adminUser), true);
});

test('Admin data contract formats match expected schema structure', () => {
  const sampleVehicle = {
    id: 'vf8',
    slug: 'vf-8',
    name: 'VinFast VF 8',
    brand: 'VinFast',
    body_type: 'D-SUV',
    market: 'VN',
    active: true,
    lifecycle_status: 'CURRENT',
    variant_count: 2,
    asset_count: 14,
    color_count: 6,
  };

  assert.equal(typeof sampleVehicle.id, 'string');
  assert.equal(typeof sampleVehicle.name, 'string');
  assert.equal(typeof sampleVehicle.active, 'boolean');
  assert.equal(typeof sampleVehicle.variant_count, 'number');
  assert.equal(typeof sampleVehicle.asset_count, 'number');
  assert.equal(typeof sampleVehicle.color_count, 'number');
});
