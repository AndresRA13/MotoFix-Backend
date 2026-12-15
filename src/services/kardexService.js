/**
 * Adjusts inventory stock and records an immutable Kardex entry inside a transaction.
 */
async function adjustPartStock(
  trx,
  {
    partId,
    qtyChange,
    movementType,
    unitCost = null,
    referenceType = '',
    referenceId = '',
    note = '',
    createdBy = ''
  }
) {
  const part = await trx('inventory').where({ id: partId }).first();
  if (!part) return null;

  const stockBefore = Number(part.stock) || 0;
  const stockAfter = Math.max(0, stockBefore + Number(qtyChange));
  const actualDelta = stockAfter - stockBefore;
  const effectiveCost = unitCost !== null && unitCost !== undefined ? Number(unitCost) : Number(part.cost_price) || 0;

  const updateFields = {
    stock: stockAfter,
    updated_at: new Date()
  };

  if (movementType === 'entrada_compra' && effectiveCost > 0) {
    updateFields.cost_price = effectiveCost;
  }

  await trx('inventory').where({ id: partId }).update(updateFields);

  await trx('inventory_movements').insert({
    part_id: partId,
    movement_type: movementType,
    qty_change: actualDelta,
    stock_before: stockBefore,
    stock_after: stockAfter,
    unit_cost: effectiveCost,
    reference_type: referenceType,
    reference_id: String(referenceId || ''),
    note: String(note || ''),
    created_by: String(createdBy || ''),
    created_at: new Date()
  });

  return {
    partId,
    stockBefore,
    stockAfter,
    qtyChange: actualDelta,
    costPrice: updateFields.cost_price ?? Number(part.cost_price) ?? 0
  };
}

module.exports = {
  adjustPartStock
};

