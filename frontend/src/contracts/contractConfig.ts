
import MilkBatch from "./MilkBatch.json";
import RoleManager from "./RoleManager.json";
import CheeseProduction from "./CheeseProduction.json";
import Distribution from "./Distribution.json";
import Retail from "./Retail.json";

export const SEPOLIA_CHAIN_ID = "11155111";

// Contract addresses deployed on Sepolia
export const MILK_BATCH_ADDRESS =
    "0x0dC869220cD0a8cd496556631912d43dFC264528";

export const ROLE_MANAGER_ADDRESS =
    "0x139BD5fCa7d9180Ca8FacC03f5eC685Cc30c9425";

export const CHEESE_PRODUCTION_ADDRESS =
    "0x705e0e22d5D1813BA5c749702634815CD4c76DFf";

export const DISTRIBUTION_ADDRESS =
    "0xd36477E4baD77691f5061A122dA45F4295C34707";

export const RETAIL_ADDRESS =
    "0x347EDE87C98809759b1eF30939997902fe8F1aB0";

// Contract ABIs
export const MILK_BATCH_ABI = MilkBatch.abi;
export const ROLE_MANAGER_ABI = RoleManager.abi;
export const CHEESE_PRODUCTION_ABI = CheeseProduction.abi;
export const DISTRIBUTION_ABI = Distribution.abi;
export const RETAIL_ABI = Retail.abi;
