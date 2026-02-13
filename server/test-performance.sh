#!/bin/bash

# Test de performance - Création de 10 commandes en parallèle

echo "=== PERFORMANCE TEST: Creating 10 orders in parallel ==="

START_TIME=$(date +%s%3N)

for i in {1..10}; do
  TABLE=$((i % 10 + 1))
  curl -s -X POST http://localhost:3000/api/orders \
    -H "Content-Type: application/json" \
    -d "{\"table_number\":$TABLE,\"total_amount\":25.50,\"items\":[{\"menu_item_id\":\"8716990b-b33d-48e4-a47a-ac528e78ec2b\",\"name\":\"Pizza Margherita\",\"category\":\"Plats\",\"quantity\":1,\"unit_price\":12.00,\"total_price\":12.00},{\"menu_item_id\":\"5e7f1480-ed64-4666-8896-b5c1c2e29cb8\",\"name\":\"Coca-Cola\",\"category\":\"Boissons\",\"quantity\":1,\"unit_price\":3.50,\"total_price\":3.50}],\"general_notes\":\"Performance test $i\",\"device_id\":\"perf-test\",\"server_name\":\"Test\"}" \
    > /tmp/order_$i.json &
done

wait

END_TIME=$(date +%s%3N)
DURATION=$((END_TIME - START_TIME))

echo "✅ All 10 orders created"
echo "⏱️  Total time: ${DURATION}ms"
echo "📊 Average per order: $((DURATION / 10))ms"

# Count successful orders
SUCCESS_COUNT=$(grep -l '"success":true' /tmp/order_*.json | wc -l)
echo "✅ Successful: $SUCCESS_COUNT/10"

# Verify in database
TOTAL_ORDERS=$(curl -s http://localhost:3000/api/orders/active | jq '.data | length')
echo "📦 Total active orders in DB: $TOTAL_ORDERS"

rm -f /tmp/order_*.json
