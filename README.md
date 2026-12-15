# BlockCheese - A cheese supply chain tracking system using blockchain

BlockCheese is a decentralised application (DApp) designed to improve transparency and traceability across the cheese supply chain. It uses Ethereum smart contracts to record and verify key supply-chain activities.

The system combines blockchain records with an off-chain database for additional information and efficient data retrieval.

## Live Application

- **Frontend:** https://blockcheese.pages.dev/
- **Backend API:** https://blockcheese-api.blockcheese.workers.dev/
- **Network:** Ethereum Sepolia Testnet

> [!IMPORTANT]
> The application is deployed on the Sepolia test network. Test ETH is required to submit blockchain transactions.

## Features

- **Role-based access control:** Supports multiple participants.
- **End-to-end traceability:** Allows users to follow a product's record through the supply chain.
- **QR code generation:** Generates QR codes that link to the traceability page.
- **Wallet authentication:** Uses MetaMask to connect wallets and sign messages when linking wallets to companies.
- **Blockchain verification:** Uses   contracts on Ethereum Sepolia to verify supply-chain records.

## System Architecture

The application uses a hybrid architecture. Ethereum smart contracts provide the authoritative record of supply-chain transactions, while Cloudflare D1 stores supplementary application data and indexed records.

### Architecture Components

| Component | Responsibility |
|---|---|
| React + TypeScript | Provides the user interface and application workflows. |
| MetaMask | Connects users' wallets and signs blockchain transactions and messages. |
| ethers.js | Connects the frontend to Ethereum and interacts with smart contracts. |
| Ethereum Sepolia | Hosts the deployed smart contracts and records blockchain transactions. |
| Solidity smart contracts | Enforce roles and manage supply-chain operations. |
| Cloudflare Workers | Provides the backend API. |
| Cloudflare D1 | Stores company profiles, wallet associations and supplementary indexed records. |

## Smart Contracts

BlockCheese uses five Solidity smart contracts deployed on Ethereum Sepolia.

| Contract | Purpose |
|---|---|
| `RoleManager` | Manages participant registration and role-based permissions. |
| `MilkBatch` | Records milk batch information. |
| `CheeseProduction` | Manages cheese production and ageing records. |
| `Distribution` | Records shipment and distribution activities. |
| `Retail` | Manages retail receipt and product availability. |

### Sepolia Contract Addresses

| Contract | Address |
|---|---|
| RoleManager | `0xa8667b8165FdEC79708BFb2A28Ef9c30bc313F24` |
| MilkBatch | `0x28c6511B0d196C3BF151c26210845365787592A2` |
| CheeseProduction | `0x93848E710D2e05311B6c8dC1F83DFb36B8793396` |
| Distribution | `0x3E974C81167Daa8a198c6E32bEdc3a186A92e905` |
| Retail | `0xa9e1491FCEc1A59c8811C26083846fA382f8F6de` |

## Tech Stack

### Frontend

![React](https://img.shields.io/badge/react-%2320232a.svg?style=flat-square&logo=react&logoColor=%2361DAFB)
![TypeScript](https://img.shields.io/badge/typescript-%23007ACC.svg?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/vite-%23646CFF.svg?style=flat-square&logo=vite&logoColor=white)
![ethers.js](https://img.shields.io/badge/ethers.js-%232533A0.svg?style=flat-square)
![MetaMask](https://img.shields.io/badge/MetaMask-%23F6851B.svg?style=flat-square&logo=metamask&logoColor=white)

### Blockchain

![Solidity](https://img.shields.io/badge/Solidity-%23363636.svg?style=flat-square&logo=solidity&logoColor=white)
![Ethereum](https://img.shields.io/badge/Ethereum-%233C3C3D.svg?style=flat-square&logo=ethereum&logoColor=white)
![Hardhat](https://img.shields.io/badge/Hardhat-%23FFF100.svg?style=flat-square&logo=hardhat&logoColor=black)
![OpenZeppelin](https://img.shields.io/badge/OpenZeppelin-%234E5EE4.svg?style=flat-square&logo=openzeppelin&logoColor=white)

### Backend & Database

![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-%23F38020.svg?style=flat-square&logo=cloudflare&logoColor=white)
![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-%23F38020.svg?style=flat-square&logo=cloudflare&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-%2307405e.svg?style=flat-square&logo=sqlite&logoColor=white)

### Development & Testing

![Node.js](https://img.shields.io/badge/node.js-6DA55F?style=flat-square&logo=node.js&logoColor=white)
![npm](https://img.shields.io/badge/npm-%23CB3837.svg?style=flat-square&logo=npm&logoColor=white)
![Git](https://img.shields.io/badge/git-%23F05033.svg?style=flat-square&logo=git&logoColor=white)
![GitHub](https://img.shields.io/badge/github-%23121011.svg?style=flat-square&logo=github&logoColor=white)
![Mocha](https://img.shields.io/badge/-mocha-%238D6748?style=flat-square&logo=mocha&logoColor=white)

## Getting Started

### Prerequisites

- Node.js and npm
- MetaMask browser extension
- A MetaMask wallet configured for Ethereum Sepolia
- Sepolia test ETH for blockchain transactions
- Cloudflare account and Wrangler CLI for local backend development

### 1. Clone the Repository

```bash
git clone https://github.com/keira-n/blockcheese
cd BlockCheese
```

### 2. Install Dependencies

Install the frontend dependencies from the project root:

```bash
npm install
```

Install backend dependencies:

```bash
cd backend
npm install
```

### 3. Configure Environment Variables
For local blockchain development, the Hardhat configuration uses:

```env
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
```
In a .env file.
>[!CAUTION]
> DO NOT SHARE OR COMMIT YOUR PRIVATE KEYS!

### 4. Run the Backend Locally

From the backend directory:

```bash
npx wrangler dev
```

### 5. Run the Frontend Locally

From the project root:

```bash
npm run dev
```

### 6. Connect MetaMask

1. Open the application.
2. Connect a MetaMask wallet.
3. Switch to Ethereum Sepolia.
4. Grant roles to wallets as Admin.

## Data Storage and Integrity

Hybrid data-storage approach:

- **Ethereum:** Stores authoritative supply-chain records and enforces transaction permissions through smart contracts.
- **Cloudflare D1:** Stores company information, wallet associations and indexed records to support application queries.

The database is not intended to replace blockchain verification. Blockchain records remain the source of truth for on-chain supply-chain operations.

Company profiles support multiple wallet addresses associated with one company. Each wallet address is associated with only one company.

## Security Considerations

The system incorporates several security measures:

- Smart-contract access control restricts operations to authorised roles.
- Solidity 0.8.x provides automatic arithmetic overflow and underflow checks.
- MetaMask requires users to approve wallet transactions and message signatures.
> [!NOTE]
> Blockchain does not guarantee the accuracy of input data.

## Future Improvements

**Potential** improvements:

- Support for additional blockchain networks.
- Further optimisation of blockchain data retrieval and indexing.
- Accounts and separate pages for participants.

## Disclaimer

> [!WARNING]
> BlockCheese is an academic project developed for educational purposes. It operates on the Ethereum Sepolia test network and is not intended for the management of real commercial supply chains.

## License

This project is licensed under the MIT License.