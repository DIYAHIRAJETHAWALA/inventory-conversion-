import { localStore } from './localStore';

export const api = {
  uploadImage: localStore.uploadImage,

  // Raw Materials
  getRawMaterials: localStore.getRawMaterials,
  getRawMaterialDetail: localStore.getRawMaterialDetail,
  createRawMaterial: localStore.createRawMaterial,
  updateRawMaterial: localStore.updateRawMaterial,
  deleteRawMaterial: localStore.deleteRawMaterial,
  deleteAllRawMaterials: localStore.deleteAllRawMaterials,
  adjustStock: localStore.adjustStock,

  // Recipes
  getRecipes: localStore.getRecipes,
  createRecipe: localStore.createRecipe,
  updateRecipe: localStore.updateRecipe,
  deleteRecipe: localStore.deleteRecipe,
  calculateRecipeConsumption: localStore.calculateRecipeConsumption,

  // Purchase Orders
  getPurchaseOrders: localStore.getPurchaseOrders,
  createPurchaseOrder: localStore.createPurchaseOrder,
  receivePurchaseOrder: localStore.receivePurchaseOrder,
  cancelPurchaseOrder: localStore.cancelPurchaseOrder,
  deletePurchaseOrder: localStore.deletePurchaseOrder,

  // Suppliers
  getSuppliers: localStore.getSuppliers,
  createSupplier: localStore.createSupplier,
  updateSupplier: localStore.updateSupplier,
  deleteSupplier: localStore.deleteSupplier,

  // Master Data
  getCategories: localStore.getCategories,
  createCategory: localStore.createCategory,
  updateCategory: localStore.updateCategory,
  deleteCategory: localStore.deleteCategory,

  getUnits: localStore.getUnits,
  createUnit: localStore.createUnit,
  deleteUnit: localStore.deleteUnit,

  getProducts: localStore.getProducts,
  createProduct: localStore.createProduct,
  deleteProduct: localStore.deleteProduct,

  getOutlets: localStore.getOutlets,
  createOutlet: localStore.createOutlet,

  // Reports & Dashboard
  getDashboard: localStore.getDashboard,
  getTransactions: localStore.getTransactions,
  getPurchaseReport: localStore.getPurchaseReport,
  getStockReport: localStore.getStockReport,
  getConsumptionReport: localStore.getConsumptionReport,
  getLowStockReport: localStore.getLowStockReport,
  getFactoryProductionReport: localStore.getFactoryProductionReport,

  // Factory Food Items (Inventory Production & Recipes)
  getFactoryItems: localStore.getFactoryItems,
  createFactoryItem: localStore.createFactoryItem,
  updateFactoryItem: localStore.updateFactoryItem,
  deleteFactoryItem: localStore.deleteFactoryItem,
  produceFactoryItem: localStore.produceFactoryItem,

  // Inventory Trader & Franchise Purchases
  getTraderDashboard: localStore.getTraderDashboard,
  getTraderProducts: localStore.getTraderProducts,
  createTraderProduct: localStore.createTraderProduct,
  updateTraderProduct: localStore.updateTraderProduct,
  addTraderProductStock: localStore.addTraderProductStock,
  deleteTraderProduct: localStore.deleteTraderProduct,

  getFranchises: localStore.getFranchises,
  createFranchise: localStore.createFranchise,
  deleteFranchise: localStore.deleteFranchise,

  getFranchisePurchases: localStore.getFranchisePurchases,
  checkoutFranchiseCart: localStore.checkoutFranchiseCart,
  createFranchisePurchase: localStore.createFranchisePurchase,
  getTraderMovements: localStore.getTraderMovements,
};
