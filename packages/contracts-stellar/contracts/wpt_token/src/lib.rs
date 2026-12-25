#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, Address, Env, String, Symbol, Vec,
};

const DAY: u32 = 17_280;
const INSTANCE_BUMP: u32 = 30 * DAY;
const INSTANCE_THRESHOLD: u32 = INSTANCE_BUMP - DAY;
const ENTRY_BUMP: u32 = 120 * DAY;
const ENTRY_THRESHOLD: u32 = ENTRY_BUMP - DAY;

#[derive(Clone)]
#[contracttype]
pub struct AllowanceKey {
    pub from: Address,
    pub spender: Address,
}

#[contracttype]
#[derive(Clone)]
pub struct AllowanceValue {
    pub amount: i128,
    pub expiration_ledger: u32,
}

#[contracttype]
#[derive(Clone)]
pub struct Checkpoint {
    pub snapshot_id: u32,
    pub value: i128,
}

#[derive(Clone)]
#[contracttype]
pub enum DataKey {
    Admin,
    Name,
    Symbol,
    Decimals,
    TotalSupply,
    Balance(Address),
    Authorized(Address),
    Allowance(AllowanceKey),
    SnapshotId,
    AccountCheckpoints(Address),
    SupplyCheckpoints,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NegativeAmount = 2,
    HolderNotAuthorized = 3,
    InsufficientBalance = 4,
    InsufficientAllowance = 5,
    InvalidExpiration = 6,
    InvalidSnapshot = 7,
}

#[contract]
pub struct WptToken;

fn read_admin(env: &Env) -> Address {
    let a: Option<Address> = env.storage().instance().get(&DataKey::Admin);
    a.unwrap()
}

fn extend_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_THRESHOLD, INSTANCE_BUMP);
}

fn read_balance(env: &Env, addr: &Address) -> i128 {
    let key = DataKey::Balance(addr.clone());
    let b: Option<i128> = env.storage().persistent().get(&key);
    match b {
        Some(v) => {
            env.storage()
                .persistent()
                .extend_ttl(&key, ENTRY_THRESHOLD, ENTRY_BUMP);
            v
        }
        None => 0,
    }
}

fn write_balance(env: &Env, addr: &Address, amount: i128) {
    let key = DataKey::Balance(addr.clone());
    let old: i128 = env.storage().persistent().get(&key).unwrap_or(0);
    update_account_checkpoint(env, addr, old);
    env.storage().persistent().set(&key, &amount);
    env.storage()
        .persistent()
        .extend_ttl(&key, ENTRY_THRESHOLD, ENTRY_BUMP);
}

fn is_authorized(env: &Env, addr: &Address) -> bool {
    let key = DataKey::Authorized(addr.clone());
    let v: Option<bool> = env.storage().persistent().get(&key);
    v.unwrap_or(false)
}

fn write_authorized(env: &Env, addr: &Address, val: bool) {
    let key = DataKey::Authorized(addr.clone());
    env.storage().persistent().set(&key, &val);
    env.storage()
        .persistent()
        .extend_ttl(&key, ENTRY_THRESHOLD, ENTRY_BUMP);
}

fn read_total_supply(env: &Env) -> i128 {
    let v: Option<i128> = env.storage().instance().get(&DataKey::TotalSupply);
    v.unwrap_or(0)
}

fn write_total_supply(env: &Env, v: i128) {
    let old = read_total_supply(env);
    update_supply_checkpoint(env, old);
    env.storage().instance().set(&DataKey::TotalSupply, &v);
}

fn current_snapshot_id(env: &Env) -> u32 {
    let v: Option<u32> = env.storage().instance().get(&DataKey::SnapshotId);
    v.unwrap_or(0)
}

fn update_account_checkpoint(env: &Env, addr: &Address, old_balance: i128) {
    let cur = current_snapshot_id(env);
    if cur == 0 {
        return;
    }
    let key = DataKey::AccountCheckpoints(addr.clone());
    let mut cps: Vec<Checkpoint> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or(Vec::new(env));
    let n = cps.len();
    let need = n == 0 || cps.get(n - 1).unwrap().snapshot_id < cur;
    if need {
        cps.push_back(Checkpoint {
            snapshot_id: cur,
            value: old_balance,
        });
        env.storage().persistent().set(&key, &cps);
        env.storage()
            .persistent()
            .extend_ttl(&key, ENTRY_THRESHOLD, ENTRY_BUMP);
    }
}

fn update_supply_checkpoint(env: &Env, old_supply: i128) {
    let cur = current_snapshot_id(env);
    if cur == 0 {
        return;
    }
    let key = DataKey::SupplyCheckpoints;
    let mut cps: Vec<Checkpoint> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or(Vec::new(env));
    let n = cps.len();
    let need = n == 0 || cps.get(n - 1).unwrap().snapshot_id < cur;
    if need {
        cps.push_back(Checkpoint {
            snapshot_id: cur,
            value: old_supply,
        });
        env.storage().persistent().set(&key, &cps);
        env.storage()
            .persistent()
            .extend_ttl(&key, ENTRY_THRESHOLD, ENTRY_BUMP);
    }
}

fn value_at(env: &Env, cps: &Vec<Checkpoint>, snapshot_id: u32, current: i128) -> i128 {
    let n = cps.len();
    let mut i = 0u32;
    while i < n {
        let cp = cps.get(i).unwrap();
        if cp.snapshot_id >= snapshot_id {
            return cp.value;
        }
        i += 1;
    }
    current
}

fn read_allowance(env: &Env, from: &Address, spender: &Address) -> AllowanceValue {
    let key = DataKey::Allowance(AllowanceKey {
        from: from.clone(),
        spender: spender.clone(),
    });
    let v: Option<AllowanceValue> = env.storage().temporary().get(&key);
    match v {
        Some(a) => {
            if a.expiration_ledger < env.ledger().sequence() {
                AllowanceValue {
                    amount: 0,
                    expiration_ledger: a.expiration_ledger,
                }
            } else {
                a
            }
        }
        None => AllowanceValue {
            amount: 0,
            expiration_ledger: 0,
        },
    }
}

fn write_allowance(env: &Env, from: &Address, spender: &Address, amount: i128, exp: u32) {
    let key = DataKey::Allowance(AllowanceKey {
        from: from.clone(),
        spender: spender.clone(),
    });
    env.storage().temporary().set(
        &key,
        &AllowanceValue {
            amount,
            expiration_ledger: exp,
        },
    );
    if amount > 0 {
        let live = exp.saturating_sub(env.ledger().sequence());
        if live > 0 {
            env.storage().temporary().extend_ttl(&key, live, live);
        }
    }
}

fn spend_allowance(env: &Env, from: &Address, spender: &Address, amount: i128) -> Result<(), Error> {
    let allow = read_allowance(env, from, spender);
    if allow.amount < amount {
        return Err(Error::InsufficientAllowance);
    }
    write_allowance(env, from, spender, allow.amount - amount, allow.expiration_ledger);
    Ok(())
}

fn check_nonneg(amount: i128) -> Result<(), Error> {
    if amount < 0 {
        Err(Error::NegativeAmount)
    } else {
        Ok(())
    }
}

fn do_transfer(env: &Env, from: &Address, to: &Address, amount: i128) -> Result<(), Error> {
    check_nonneg(amount)?;
    extend_instance(env);
    if !is_authorized(env, from) || !is_authorized(env, to) {
        return Err(Error::HolderNotAuthorized);
    }
    let fb = read_balance(env, from);
    if fb < amount {
        return Err(Error::InsufficientBalance);
    }
    write_balance(env, from, fb - amount);
    let tb = read_balance(env, to);
    write_balance(env, to, tb + amount);
    env.events()
        .publish((Symbol::new(env, "transfer"), from.clone(), to.clone()), amount);
    Ok(())
}

fn do_burn(env: &Env, from: &Address, amount: i128) -> Result<(), Error> {
    check_nonneg(amount)?;
    extend_instance(env);
    let fb = read_balance(env, from);
    if fb < amount {
        return Err(Error::InsufficientBalance);
    }
    write_balance(env, from, fb - amount);
    write_total_supply(env, read_total_supply(env) - amount);
    env.events()
        .publish((Symbol::new(env, "burn"), from.clone()), amount);
    Ok(())
}

#[contractimpl]
impl WptToken {
    pub fn initialize(
        env: Env,
        admin: Address,
        decimals: u32,
        name: String,
        symbol: String,
    ) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Decimals, &decimals);
        env.storage().instance().set(&DataKey::Name, &name);
        env.storage().instance().set(&DataKey::Symbol, &symbol);
        env.storage().instance().set(&DataKey::TotalSupply, &0i128);
        extend_instance(&env);
        Ok(())
    }

    pub fn mint(env: Env, to: Address, amount: i128) -> Result<(), Error> {
        check_nonneg(amount)?;
        read_admin(&env).require_auth();
        extend_instance(&env);
        if !is_authorized(&env, &to) {
            return Err(Error::HolderNotAuthorized);
        }
        let bal = read_balance(&env, &to);
        write_balance(&env, &to, bal + amount);
        write_total_supply(&env, read_total_supply(&env) + amount);
        env.events()
            .publish((Symbol::new(&env, "mint"), to.clone()), amount);
        Ok(())
    }

    pub fn clawback(env: Env, from: Address, amount: i128) -> Result<(), Error> {
        check_nonneg(amount)?;
        read_admin(&env).require_auth();
        extend_instance(&env);
        let bal = read_balance(&env, &from);
        if bal < amount {
            return Err(Error::InsufficientBalance);
        }
        write_balance(&env, &from, bal - amount);
        write_total_supply(&env, read_total_supply(&env) - amount);
        env.events()
            .publish((Symbol::new(&env, "clawback"), from.clone()), amount);
        Ok(())
    }

    pub fn set_authorized(env: Env, id: Address, authorize: bool) -> Result<(), Error> {
        read_admin(&env).require_auth();
        extend_instance(&env);
        write_authorized(&env, &id, authorize);
        env.events()
            .publish((Symbol::new(&env, "set_auth"), id.clone()), authorize);
        Ok(())
    }

    pub fn authorized(env: Env, id: Address) -> bool {
        is_authorized(&env, &id)
    }

    pub fn set_admin(env: Env, new_admin: Address) -> Result<(), Error> {
        read_admin(&env).require_auth();
        extend_instance(&env);
        env.storage().instance().set(&DataKey::Admin, &new_admin);
        env.events()
            .publish((Symbol::new(&env, "set_admin"),), new_admin);
        Ok(())
    }

    pub fn admin(env: Env) -> Address {
        read_admin(&env)
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) -> Result<(), Error> {
        from.require_auth();
        do_transfer(&env, &from, &to, amount)
    }

    pub fn transfer_from(
        env: Env,
        spender: Address,
        from: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), Error> {
        spender.require_auth();
        check_nonneg(amount)?;
        spend_allowance(&env, &from, &spender, amount)?;
        do_transfer(&env, &from, &to, amount)
    }

    pub fn approve(
        env: Env,
        from: Address,
        spender: Address,
        amount: i128,
        expiration_ledger: u32,
    ) -> Result<(), Error> {
        from.require_auth();
        check_nonneg(amount)?;
        if amount > 0 && expiration_ledger < env.ledger().sequence() {
            return Err(Error::InvalidExpiration);
        }
        write_allowance(&env, &from, &spender, amount, expiration_ledger);
        extend_instance(&env);
        env.events().publish(
            (Symbol::new(&env, "approve"), from, spender),
            (amount, expiration_ledger),
        );
        Ok(())
    }

    pub fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        read_allowance(&env, &from, &spender).amount
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        read_balance(&env, &id)
    }

    pub fn burn(env: Env, from: Address, amount: i128) -> Result<(), Error> {
        from.require_auth();
        do_burn(&env, &from, amount)
    }

    pub fn burn_from(env: Env, spender: Address, from: Address, amount: i128) -> Result<(), Error> {
        spender.require_auth();
        check_nonneg(amount)?;
        spend_allowance(&env, &from, &spender, amount)?;
        do_burn(&env, &from, amount)
    }

    pub fn total_supply(env: Env) -> i128 {
        read_total_supply(&env)
    }

    pub fn snapshot(env: Env) -> u32 {
        read_admin(&env).require_auth();
        extend_instance(&env);
        let id = current_snapshot_id(&env) + 1;
        env.storage().instance().set(&DataKey::SnapshotId, &id);
        env.events().publish((Symbol::new(&env, "snapshot"),), id);
        id
    }

    pub fn current_snapshot(env: Env) -> u32 {
        current_snapshot_id(&env)
    }

    pub fn balance_at(env: Env, id: Address, snapshot_id: u32) -> Result<i128, Error> {
        let cur = current_snapshot_id(&env);
        if snapshot_id == 0 || snapshot_id > cur {
            return Err(Error::InvalidSnapshot);
        }
        let cps: Vec<Checkpoint> = env
            .storage()
            .persistent()
            .get(&DataKey::AccountCheckpoints(id.clone()))
            .unwrap_or(Vec::new(&env));
        Ok(value_at(&env, &cps, snapshot_id, read_balance(&env, &id)))
    }

    pub fn total_supply_at(env: Env, snapshot_id: u32) -> Result<i128, Error> {
        let cur = current_snapshot_id(&env);
        if snapshot_id == 0 || snapshot_id > cur {
            return Err(Error::InvalidSnapshot);
        }
        let cps: Vec<Checkpoint> = env
            .storage()
            .persistent()
            .get(&DataKey::SupplyCheckpoints)
            .unwrap_or(Vec::new(&env));
        Ok(value_at(&env, &cps, snapshot_id, read_total_supply(&env)))
    }
    pub fn decimals(env: Env) -> u32 {
        let v: Option<u32> = env.storage().instance().get(&DataKey::Decimals);
        v.unwrap()
    }
    pub fn name(env: Env) -> String {
        let v: Option<String> = env.storage().instance().get(&DataKey::Name);
        v.unwrap()
    }
    pub fn symbol(env: Env) -> String {
        let v: Option<String> = env.storage().instance().get(&DataKey::Symbol);
        v.unwrap()
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn test_mint_requires_authorized_holder() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let inv = Address::generate(&env);
        let id = env.register(WptToken, ());
        let c = WptTokenClient::new(&env, &id);
        c.initialize(
            &admin,
            &7u32,
            &String::from_str(&env, "Wind Power Token"),
            &String::from_str(&env, "WPT"),
        );

        assert!(c.try_mint(&inv, &1_000).is_err());

        c.set_authorized(&inv, &true);
        c.mint(&inv, &1_000);
        assert_eq!(c.balance(&inv), 1_000);
        assert_eq!(c.total_supply(), 1_000);
    }

    #[test]
    fn test_transfer_and_clawback() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let a = Address::generate(&env);
        let b = Address::generate(&env);
        let id = env.register(WptToken, ());
        let c = WptTokenClient::new(&env, &id);
        c.initialize(
            &admin,
            &7u32,
            &String::from_str(&env, "WPT"),
            &String::from_str(&env, "WPT"),
        );
        c.set_authorized(&a, &true);
        c.set_authorized(&b, &true);
        c.mint(&a, &1_000);

        c.transfer(&a, &b, &400);
        assert_eq!(c.balance(&a), 600);
        assert_eq!(c.balance(&b), 400);

        c.clawback(&b, &400);
        assert_eq!(c.balance(&b), 0);
        assert_eq!(c.total_supply(), 600);
    }

    #[test]
    fn test_transfer_blocked_when_not_authorized() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let a = Address::generate(&env);
        let b = Address::generate(&env);
        let id = env.register(WptToken, ());
        let c = WptTokenClient::new(&env, &id);
        c.initialize(
            &admin,
            &7u32,
            &String::from_str(&env, "WPT"),
            &String::from_str(&env, "WPT"),
        );
        c.set_authorized(&a, &true);
        c.mint(&a, &1_000);
        assert!(c.try_transfer(&a, &b, &100).is_err());
    }

    #[test]
    fn test_snapshot_freezes_balance_for_reads() {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        let a = Address::generate(&env);
        let b = Address::generate(&env);
        let id = env.register(WptToken, ());
        let c = WptTokenClient::new(&env, &id);
        c.initialize(
            &admin,
            &7u32,
            &String::from_str(&env, "WPT"),
            &String::from_str(&env, "WPT"),
        );
        c.set_authorized(&a, &true);
        c.set_authorized(&b, &true);
        c.mint(&a, &700);
        c.mint(&b, &300);

        let snap = c.snapshot();
        assert_eq!(snap, 1);

        c.transfer(&a, &b, &700);
        assert_eq!(c.balance(&a), 0);
        assert_eq!(c.balance(&b), 1000);
        assert_eq!(c.balance_at(&a, &snap), 700);
        assert_eq!(c.balance_at(&b, &snap), 300);
        assert_eq!(c.total_supply_at(&snap), 1000);
    }
}

#[cfg(test)]
mod spec_tests;
